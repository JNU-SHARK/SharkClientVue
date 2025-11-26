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
 * 帧头协议格式（12字节）:
 * - [0-3]   uint32 LE: payload 长度
 * - [4-7]   uint32 LE: 时间戳 (ms)
 * - [8]     uint8:     帧类型 (0=MJPEG, 1=H.264, 2=H.265)
 * - [9]     uint8:     帧标志 (bit0=关键帧)
 * - [10-11] uint16 LE: 保留/序列号
 */
const FRAME_HEADER_SIZE = 12

// 帧类型常量
const FRAME_TYPE = {
  MJPEG: 0,
  H264: 1,
  H265: 2
} as const

// H.264 NAL 单元类型
const NAL_TYPE = {
  NON_IDR: 1,
  IDR: 5,
  SEI: 6,
  SPS: 7,
  PPS: 8
} as const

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
let frameBuffer: Buffer | null = null
let expectedFrameSize = 0
let currentCodec: UdpCodecType = 'auto'
let stats: UdpStats = {
  receivedFrames: 0,
  droppedFrames: 0,
  totalBytes: 0,
  lastFrameTime: 0,
  errors: 0
}

// 帧标识符（用于裸流检测）
const JPEG_SOI = Buffer.from([0xff, 0xd8])
const JPEG_EOI = Buffer.from([0xff, 0xd9])
const H264_START_CODE_3 = Buffer.from([0x00, 0x00, 0x01])
const H264_START_CODE_4 = Buffer.from([0x00, 0x00, 0x00, 0x01])

// ==================== IPC 初始化 ====================
export function initUdpBridge(window: BrowserWindow): void {
  mainWindow = window
  console.log('[UDP Bridge] 初始化 UDP 桥接模块')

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
    console.log('[UDP Bridge] 启动 UDP 服务器:', config)
    currentCodec = config.codec || 'auto'
    console.log('[UDP Bridge] 编码模式:', currentCodec)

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
          console.log('[UDP Bridge] 尝试重启 UDP 服务器...')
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
    console.log('[UDP Bridge] 停止 UDP 服务器')
    try {
      udpServer.close()
    } catch (e) {
      console.warn('[UDP Bridge] 关闭服务器出错:', e)
    }
    udpServer = null
  }
  frameBuffer = null
  expectedFrameSize = 0
}

// ==================== 帧处理 ====================
function handleUdpMessage(msg: Buffer): void {
  if (!mainWindow || mainWindow.isDestroyed()) return

  stats.totalBytes += msg.length

  // 尝试解析帧头协议
  if (msg.length >= FRAME_HEADER_SIZE) {
    const frameInfo = parseFrameHeader(msg)
    if (frameInfo) {
      // 带帧头的数据包
      const payload = msg.subarray(FRAME_HEADER_SIZE)
      if (payload.length === frameInfo.payloadLength) {
        sendFrameToRenderer(payload, frameInfo)
        return
      }
      // 长度不匹配，可能是分片，暂存
      console.warn(
        '[UDP Bridge] 帧长度不匹配，期望:',
        frameInfo.payloadLength,
        '实际:',
        payload.length
      )
    }
  }

  // 无帧头或帧头解析失败，尝试检测裸流格式
  const detectedType = detectFrameType(msg)

  if (currentCodec === 'auto' || currentCodec === detectedType.type) {
    if (detectedType.type === 'jpeg') {
      handleMjpegData(msg)
    } else if (detectedType.type === 'h264' || detectedType.type === 'h265') {
      handleH264Data(msg, detectedType)
    } else {
      handleRawData(msg)
    }
    return
  }

  // 强制按指定编码处理
  if (currentCodec === 'mjpeg') {
    handleMjpegData(msg)
  } else if (currentCodec === 'h264' || currentCodec === 'h265') {
    handleH264Data(msg, { type: currentCodec, isKeyframe: false, timestamp: Date.now() })
  }
}

/**
 * 解析帧头协议
 */
function parseFrameHeader(data: Buffer): (FrameInfo & { payloadLength: number }) | null {
  if (data.length < FRAME_HEADER_SIZE) return null

  const payloadLength = data.readUInt32LE(0)
  const timestamp = data.readUInt32LE(4)
  const frameType = data.readUInt8(8)
  const flags = data.readUInt8(9)
  const sequence = data.readUInt16LE(10)

  // 校验帧长度合理性
  if (payloadLength <= 0 || payloadLength > 10 * 1024 * 1024) {
    return null
  }

  // 校验帧类型
  if (frameType > 2) {
    return null
  }

  const isKeyframe = (flags & 0x01) !== 0
  let type: FrameInfo['type'] = 'unknown'

  switch (frameType) {
    case FRAME_TYPE.MJPEG:
      type = 'jpeg'
      break
    case FRAME_TYPE.H264:
      type = 'h264'
      break
    case FRAME_TYPE.H265:
      type = 'h265'
      break
  }

  return {
    type,
    isKeyframe,
    timestamp,
    sequence,
    payloadLength
  }
}

/**
 * 检测裸流帧类型（无帧头时使用）
 */
function detectFrameType(data: Buffer): FrameInfo {
  const timestamp = Date.now()

  // 检测 JPEG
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
    const nalType = nalHeader & 0x1f

    const isKeyframe =
      nalType === NAL_TYPE.IDR || nalType === NAL_TYPE.SPS || nalType === NAL_TYPE.PPS

    return {
      type: 'h264',
      isKeyframe,
      nalType,
      timestamp
    }
  }

  return { type: 'unknown', isKeyframe: false, timestamp }
}

// ==================== 编码格式处理 ====================
function handleMjpegData(msg: Buffer): void {
  if (isCompleteJpegFrame(msg)) {
    sendFrameToRenderer(msg, { type: 'jpeg', isKeyframe: true, timestamp: Date.now() })
    return
  }

  // 尝试解析分片帧头
  if (msg.length >= 12) {
    const frameSize = msg.readUInt32LE(0)
    const chunkIndex = msg.readUInt32LE(4)
    const totalChunks = msg.readUInt32LE(8)
    const payload = msg.subarray(12)

    if (frameSize > 0 && frameSize < 10 * 1024 * 1024 && totalChunks > 0 && totalChunks < 1000) {
      handleFragmentedFrame(frameSize, chunkIndex, totalChunks, payload)
      return
    }
  }

  handleRawJpegData(msg)
}

function handleH264Data(msg: Buffer, frameInfo: FrameInfo): void {
  sendFrameToRenderer(msg, frameInfo)
}

function handleRawData(msg: Buffer): void {
  handleRawJpegData(msg)
}

function isCompleteJpegFrame(data: Buffer): boolean {
  if (data.length < 4) return false
  return (
    data[0] === 0xff &&
    data[1] === 0xd8 &&
    data[data.length - 2] === 0xff &&
    data[data.length - 1] === 0xd9
  )
}

function handleFragmentedFrame(
  frameSize: number,
  chunkIndex: number,
  totalChunks: number,
  payload: Buffer
): void {
  if (chunkIndex === 0) {
    frameBuffer = Buffer.alloc(frameSize)
    expectedFrameSize = frameSize
  }

  if (!frameBuffer || expectedFrameSize !== frameSize) {
    stats.droppedFrames++
    frameBuffer = null
    return
  }

  const chunkSize = Math.ceil(frameSize / totalChunks)
  const offset = chunkIndex * chunkSize
  payload.copy(frameBuffer, offset)

  if (chunkIndex === totalChunks - 1) {
    if (isCompleteJpegFrame(frameBuffer)) {
      sendFrameToRenderer(frameBuffer, { type: 'jpeg', isKeyframe: true, timestamp: Date.now() })
    } else {
      stats.droppedFrames++
    }
    frameBuffer = null
    expectedFrameSize = 0
  }
}

function handleRawJpegData(data: Buffer): void {
  const soiIndex = data.indexOf(JPEG_SOI)
  const eoiIndex = data.indexOf(JPEG_EOI)
  const jpegInfo: FrameInfo = { type: 'jpeg', isKeyframe: true, timestamp: Date.now() }

  if (soiIndex !== -1 && eoiIndex !== -1 && eoiIndex > soiIndex) {
    const frame = data.subarray(soiIndex, eoiIndex + 2)
    sendFrameToRenderer(frame, jpegInfo)
    frameBuffer = null
    return
  }

  if (soiIndex !== -1) {
    frameBuffer = Buffer.from(data.subarray(soiIndex))
    return
  }

  if (frameBuffer && eoiIndex !== -1) {
    const combined = Buffer.concat([frameBuffer, data.subarray(0, eoiIndex + 2)])
    sendFrameToRenderer(combined, jpegInfo)
    frameBuffer = null
    return
  }

  if (frameBuffer) {
    frameBuffer = Buffer.concat([frameBuffer, data])
    if (frameBuffer.length > 5 * 1024 * 1024) {
      console.warn('[UDP Bridge] 帧缓冲区过大，丢弃')
      stats.droppedFrames++
      frameBuffer = null
    }
  }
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
  console.log('[UDP Bridge] 清理资源')
  stopUdpServer()
  mainWindow = null
}
