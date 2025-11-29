import { ipcMain, BrowserWindow } from 'electron'
import * as dgram from 'dgram'

let udpServer: dgram.Socket | null = null
let mainWindow: BrowserWindow | null = null

// ==================== 类型定义 ====================
export type UdpCodecType = 'mjpeg' | 'h264' | 'h265' | 'auto'

interface UdpConfig {
  host: string
  port: number
  bufferSize: number
  codec: UdpCodecType
}

/**
 * UDP 分片协议格式（8字节帧头）:
 * - [0-1]   uint16 BE: 帧编号（递增）
 * - [2-3]   uint16 BE: 当前帧内分片序号（从0开始）
 * - [4-7]   uint32 BE: 当前帧总字节数
 *
 * 每个 UDP 包结构: [8字节帧头] + [实际码流数据]
 */
const FRAME_HEADER_SIZE = 8

// 调试模式开关（设为 false 关闭所有 UDP Bridge 日志）
const DEBUG_MODE = false

// H.264 NAL 单元类型（用于帧类型检测）
const NAL_TYPE_H264 = {
  NON_IDR: 1,
  IDR: 5,
  SEI: 6,
  SPS: 7,
  PPS: 8
} as const

// H.265/HEVC NAL 单元类型
const NAL_TYPE_H265 = {
  TRAIL_N: 0,
  TRAIL_R: 1,
  IDR_W_RADL: 19,
  IDR_N_LP: 20,
  CRA_NUT: 21,
  VPS: 32,
  SPS: 33,
  PPS: 34,
  AUD: 35
} as const

// H.264/H.265 起始码
const H264_START_CODE_3 = Buffer.from([0x00, 0x00, 0x01])
const H264_START_CODE_4 = Buffer.from([0x00, 0x00, 0x00, 0x01])

// 帧信息接口
export interface FrameInfo {
  type: 'jpeg' | 'h264' | 'h265' | 'unknown'
  isKeyframe: boolean
  timestamp: number
  sequence?: number
  nalType?: number
}

// 统计信息
interface UdpStats {
  receivedFrames: number
  droppedFrames: number
  totalBytes: number
  lastFrameTime: number
  errors: number
}

// ==================== 状态变量 ====================
// 帧重组缓冲区
interface FrameAssembly {
  frameNumber: number // 当前帧编号
  totalSize: number // 帧总字节数
  receivedFragments: Map<number, Buffer> // 分片序号 -> 分片数据
  fragmentCount: number // 已接收分片数
  lastUpdateTime: number // 最后更新时间
}

let currentFrame: FrameAssembly | null = null
let lastFrameNumber = -1
let currentCodec: UdpCodecType = 'auto'
let stats: UdpStats = {
  receivedFrames: 0,
  droppedFrames: 0,
  totalBytes: 0,
  lastFrameTime: 0,
  errors: 0
}

// ==================== IPC 初始化 ====================
export function initUdpBridge(window: BrowserWindow): void {
  mainWindow = window
  if (DEBUG_MODE) console.log('[UDP Bridge] 初始化 UDP 桥接模块')

  ipcMain.handle(
    'udp-stream-start',
    async (_event, config: UdpConfig): Promise<{ success: boolean; error?: string }> => {
      return startUdpServer(config)
    }
  )

  ipcMain.handle('udp-stream-stop', async (): Promise<{ success: boolean }> => {
    stopUdpServer()
    return { success: true }
  })

  ipcMain.handle(
    'udp-stream-status',
    (): { running: boolean; host?: string; port?: number; stats?: UdpStats } => {
      if (udpServer) {
        const address = udpServer.address()
        if (address && typeof address !== 'string') {
          return { running: true, host: address.address, port: address.port, stats }
        }
        return { running: true, stats }
      }
      return { running: false }
    }
  )
}

// ==================== UDP 服务器管理 ====================
function startUdpServer(config: UdpConfig): { success: boolean; error?: string } {
  if (udpServer) {
    stopUdpServer()
  }

  // 重置统计
  stats = {
    receivedFrames: 0,
    droppedFrames: 0,
    totalBytes: 0,
    lastFrameTime: 0,
    errors: 0
  }

  try {
    if (DEBUG_MODE) console.log('[UDP Bridge] 启动 UDP 服务器:', config)
    currentCodec = config.codec || 'auto'
    if (DEBUG_MODE) console.log('[UDP Bridge] 编码模式:', currentCodec)

    udpServer = dgram.createSocket({
      type: 'udp4',
      reuseAddr: true
    })

    udpServer.on('listening', () => {
      if (udpServer) {
        try {
          udpServer.setRecvBufferSize(config.bufferSize)
        } catch (e) {
          console.warn('[UDP Bridge] 设置缓冲区大小失败:', e)
        }
        const address = udpServer.address()
        if (DEBUG_MODE)
          console.log(`[UDP Bridge] UDP 服务器监听: ${address.address}:${address.port}`)
      }
    })

    udpServer.on('message', (msg: Buffer) => {
      handleUdpMessage(msg)
    })

    udpServer.on('error', (err: Error) => {
      stats.errors++
      console.error('[UDP Bridge] UDP 服务器错误:', err.message)
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('udp-stream-error', {
          message: err.message,
          stats
        })
      }
      // 尝试重启
      setTimeout(() => {
        if (udpServer) {
          if (DEBUG_MODE) console.log('[UDP Bridge] 尝试重启 UDP 服务器...')
          stopUdpServer()
          startUdpServer(config)
        }
      }, 1000)
    })

    udpServer.bind(config.port, config.host)
    return { success: true }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error)
    console.error('[UDP Bridge] 启动失败:', errorMessage)
    stats.errors++
    return { success: false, error: errorMessage }
  }
}

function stopUdpServer(): void {
  if (udpServer) {
    if (DEBUG_MODE) console.log('[UDP Bridge] 停止 UDP 服务器')
    try {
      udpServer.close()
    } catch (e) {
      console.warn('[UDP Bridge] 关闭服务器出错:', e)
    }
    udpServer = null
  }
  // 清理帧重组状态
  currentFrame = null
  lastFrameNumber = -1
}

// ==================== 帧处理 ====================
/**
 * 处理 UDP 数据包（新协议：8字节帧头）
 */
function handleUdpMessage(msg: Buffer): void {
  if (!mainWindow || mainWindow.isDestroyed()) return

  stats.totalBytes += msg.length

  // 检查最小包大小（至少包含帧头）
  if (msg.length < FRAME_HEADER_SIZE) {
    console.warn('[UDP Bridge] 数据包太小，丢弃:', msg.length, 'bytes')
    stats.droppedFrames++
    return
  }

  try {
    // 解析 8 字节帧头（Big Endian）
    const frameNumber = msg.readUInt16BE(0) // 帧编号
    const fragmentIndex = msg.readUInt16BE(2) // 分片序号
    const totalFrameSize = msg.readUInt32BE(4) // 帧总字节数

    // 提取码流数据（去掉帧头）
    const fragmentData = msg.subarray(FRAME_HEADER_SIZE)

    // 单分片完整帧优化：如果分片序号为0且分片大小等于帧总大小，直接发送
    if (fragmentIndex === 0 && fragmentData.length === totalFrameSize) {
      const frameInfo = detectFrameType(fragmentData)
      sendFrameToRenderer(fragmentData, frameInfo)

      // 更新帧编号（避免重复接收）
      lastFrameNumber = frameNumber
      return
    }

    // 检测新帧（多分片情况）
    if (frameNumber !== lastFrameNumber) {
      // 如果有未完成的旧帧，先丢弃
      if (currentFrame && currentFrame.frameNumber !== frameNumber) {
        if (DEBUG_MODE)
          console.warn(
            `[UDP Bridge] 丢弃未完成帧 ${currentFrame.frameNumber} (收到 ${currentFrame.fragmentCount} 个分片)`
          )
        stats.droppedFrames++
      }

      // 初始化新帧
      currentFrame = {
        frameNumber,
        totalSize: totalFrameSize,
        receivedFragments: new Map(),
        fragmentCount: 0,
        lastUpdateTime: Date.now()
      }
      lastFrameNumber = frameNumber

      if (DEBUG_MODE)
        console.log(`[UDP Bridge] 开始多分片帧 ${frameNumber}, 总大小: ${totalFrameSize}`)
    }

    // 验证帧总大小一致性
    if (currentFrame && currentFrame.totalSize !== totalFrameSize) {
      console.error(
        `[UDP Bridge] 帧大小不一致! 帧=${frameNumber}, 期望=${currentFrame.totalSize}, 实际=${totalFrameSize}`
      )
      stats.errors++
      return
    }

    // 存储分片数据（避免重复分片）
    if (currentFrame && !currentFrame.receivedFragments.has(fragmentIndex)) {
      currentFrame.receivedFragments.set(fragmentIndex, fragmentData)
      currentFrame.fragmentCount++
      currentFrame.lastUpdateTime = Date.now()

      // 计算当前已接收字节数
      let receivedBytes = 0
      currentFrame.receivedFragments.forEach((frag) => {
        receivedBytes += frag.length
      })

      // 每10个分片打印一次进度（调试模式）
      if (
        DEBUG_MODE &&
        (currentFrame.fragmentCount % 10 === 0 || receivedBytes >= totalFrameSize)
      ) {
        console.log(
          `[UDP Bridge] 帧 ${frameNumber} 进度: ${receivedBytes}/${totalFrameSize} (${currentFrame.fragmentCount} 分片)`
        )
      }

      // 检查是否接收完整帧
      if (receivedBytes >= totalFrameSize) {
        assembleAndSendFrame()
      }
    }
  } catch (error) {
    console.error('[UDP Bridge] 解析数据包失败:', error)
    stats.errors++
  }
}

/**
 * 组装完整帧并发送到渲染器
 */
function assembleAndSendFrame(): void {
  if (!currentFrame) return

  try {
    // 按分片序号排序并组装
    const sortedFragments = Array.from(currentFrame.receivedFragments.entries())
      .sort((a, b) => a[0] - b[0]) // 按分片序号排序
      .map((entry) => entry[1]) // 提取 Buffer

    const completeFrame = Buffer.concat(sortedFragments)

    if (DEBUG_MODE)
      console.log(
        `[UDP Bridge] 组装完成帧 ${currentFrame.frameNumber}, 大小: ${completeFrame.length}/${currentFrame.totalSize}`
      )

    // 验证大小
    if (completeFrame.length !== currentFrame.totalSize) {
      if (DEBUG_MODE)
        console.warn(
          `[UDP Bridge] 帧大小不匹配! 组装=${completeFrame.length}, 期望=${currentFrame.totalSize}`
        )
    }

    // 检测帧类型并发送
    const frameInfo = detectFrameType(completeFrame)
    sendFrameToRenderer(completeFrame, frameInfo)

    // 清理当前帧
    currentFrame = null
  } catch (error) {
    console.error('[UDP Bridge] 组装帧失败:', error)
    stats.errors++
    stats.droppedFrames++
    currentFrame = null
  }
}

/**
 * 检测帧类型（用于自动识别编码格式）
 */
function detectFrameType(data: Buffer): FrameInfo {
  const timestamp = Date.now()

  // 检测 JPEG (0xFFD8 开头)
  if (data.length >= 2 && data[0] === 0xff && data[1] === 0xd8) {
    return { type: 'jpeg', isKeyframe: true, timestamp }
  }

  // 检测 H.264/H.265 NAL 单元
  let nalStartIndex = -1

  if (data.length >= 5 && data.indexOf(H264_START_CODE_4) === 0) {
    nalStartIndex = 4
  } else if (data.length >= 4 && data.indexOf(H264_START_CODE_3) === 0) {
    nalStartIndex = 3
  }

  if (nalStartIndex > 0 && data.length > nalStartIndex) {
    const nalHeader = data[nalStartIndex]

    // H.265 使用高6位作为NAL类型 (forbidden_zero_bit[1] + nal_unit_type[6] + ...)
    const nalTypeH265 = (nalHeader >> 1) & 0x3f

    // H.264 使用低5位作为NAL类型 (forbidden_zero_bit[1] + nal_ref_idc[2] + nal_unit_type[5])
    const nalTypeH264 = nalHeader & 0x1f

    // 先尝试检测 H.265
    if (
      nalTypeH265 === NAL_TYPE_H265.VPS ||
      nalTypeH265 === NAL_TYPE_H265.SPS ||
      nalTypeH265 === NAL_TYPE_H265.PPS ||
      nalTypeH265 === NAL_TYPE_H265.IDR_W_RADL ||
      nalTypeH265 === NAL_TYPE_H265.IDR_N_LP ||
      nalTypeH265 === NAL_TYPE_H265.CRA_NUT
    ) {
      const isKeyframe =
        nalTypeH265 === NAL_TYPE_H265.IDR_W_RADL ||
        nalTypeH265 === NAL_TYPE_H265.IDR_N_LP ||
        nalTypeH265 === NAL_TYPE_H265.CRA_NUT ||
        nalTypeH265 === NAL_TYPE_H265.VPS ||
        nalTypeH265 === NAL_TYPE_H265.SPS ||
        nalTypeH265 === NAL_TYPE_H265.PPS

      if (DEBUG_MODE)
        console.log(`[UDP Bridge] 检测到 H.265 NAL: 类型=${nalTypeH265}, 关键帧=${isKeyframe}`)

      return {
        type: 'h265',
        isKeyframe,
        nalType: nalTypeH265,
        timestamp
      }
    }

    // 如果不是 H.265，尝试 H.264
    const isKeyframeH264 =
      nalTypeH264 === NAL_TYPE_H264.IDR ||
      nalTypeH264 === NAL_TYPE_H264.SPS ||
      nalTypeH264 === NAL_TYPE_H264.PPS

    if (DEBUG_MODE)
      console.log(`[UDP Bridge] 检测到 H.264 NAL: 类型=${nalTypeH264}, 关键帧=${isKeyframeH264}`)

    return {
      type: 'h264',
      isKeyframe: isKeyframeH264,
      nalType: nalTypeH264,
      timestamp
    }
  }

  if (DEBUG_MODE) console.warn('[UDP Bridge] 未知帧类型, 大小:', data.length)
  return { type: 'unknown', isKeyframe: false, timestamp }
}

// ==================== 帧发送 ====================
function sendFrameToRenderer(frame: Buffer, frameInfo: FrameInfo): void {
  if (!mainWindow || mainWindow.isDestroyed()) return

  try {
    stats.receivedFrames++
    stats.lastFrameTime = Date.now()

    const data = frame.buffer.slice(frame.byteOffset, frame.byteOffset + frame.byteLength)

    // 通过 IPC 发送帧数据和元信息到渲染进程
    mainWindow.webContents.send('udp-stream-frame', {
      data,
      info: frameInfo
    })
  } catch (e) {
    stats.errors++
    console.warn('[UDP Bridge] 发送帧失败:', e)
  }
}

// ==================== 清理 ====================
export function cleanupUdpBridge(): void {
  if (DEBUG_MODE) console.log('[UDP Bridge] 清理资源')
  stopUdpServer()
  mainWindow = null
}
