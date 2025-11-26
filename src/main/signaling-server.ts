import { ipcMain, BrowserWindow } from 'electron'
import * as http from 'http'
import WebSocket, { WebSocketServer } from 'ws'
import * as os from 'os'

let httpServer: http.Server | null = null
let wss: WebSocketServer | null = null
let mainWindow: BrowserWindow | null = null

// 客户端连接管理
const clients: Map<string, WebSocket> = new Map()
let clientIdCounter = 0

/**
 * 获取本机局域网 IP 地址
 * 优先选择无线网卡（Wi-Fi），适合手机/笔记本连接
 */
function getLocalIP(): string {
  const interfaces = os.networkInterfaces()
  const candidates: { address: string; priority: number; name: string }[] = []

  for (const name of Object.keys(interfaces)) {
    // 跳过虚拟网卡（VMware, VirtualBox, Docker 等）
    const lowerName = name.toLowerCase()
    if (
      lowerName.includes('vmware') ||
      lowerName.includes('virtualbox') ||
      lowerName.includes('vbox') ||
      lowerName.includes('docker') ||
      lowerName.includes('vethernet') ||
      lowerName.includes('hyper-v')
    ) {
      continue
    }

    for (const iface of interfaces[name] || []) {
      // 跳过 IPv6 和内部地址
      if (iface.family === 'IPv4' && !iface.internal) {
        const addr = iface.address
        let priority = 0

        // 基础优先级：192.168.x.x > 10.x.x.x > 172.16-31.x.x > 其他
        if (addr.startsWith('192.168.')) {
          priority = 100
        } else if (addr.startsWith('10.')) {
          priority = 90
        } else if (addr.match(/^172\.(1[6-9]|2[0-9]|3[0-1])\./)) {
          priority = 80
        } else {
          priority = 10
        }

        // 无线网卡优先（Wi-Fi, WLAN, Wireless）
        if (
          lowerName.includes('wi-fi') ||
          lowerName.includes('wifi') ||
          lowerName.includes('wlan') ||
          lowerName.includes('wireless')
        ) {
          priority += 20
        }

        candidates.push({ address: addr, priority, name })
      }
    }
  }

  // 按优先级排序，返回最高优先级的地址
  candidates.sort((a, b) => b.priority - a.priority)

  if (candidates.length > 0) {
    console.log(
      '[信令服务器] 可用 IP 地址:',
      candidates.map((c) => `${c.address} (${c.name})`).join(', ')
    )
    console.log('[信令服务器] 选择:', candidates[0].address, `(${candidates[0].name})`)
    return candidates[0].address
  }

  return '127.0.0.1'
}

/**
 * 初始化信令服务器 IPC
 */
export function initSignalingServer(window: BrowserWindow): void {
  mainWindow = window
  console.log('[信令服务器] 初始化 IPC')

  ipcMain.handle('start-signaling-server', async () => {
    return startServer()
  })

  ipcMain.handle('stop-signaling-server', async () => {
    stopServer()
    return { success: true }
  })

  // 接收渲染器发送的 SDP Answer
  ipcMain.on(
    'signaling-answer',
    (_event, data: { clientId: string; answer: RTCSessionDescriptionInit }) => {
      const client = clients.get(data.clientId)
      if (client && client.readyState === WebSocket.OPEN) {
        client.send(
          JSON.stringify({
            type: 'answer',
            sdp: data.answer
          })
        )
        console.log('[信令服务器] 发送 Answer 到客户端:', data.clientId)
      }
    }
  )

  // 接收渲染器发送的 ICE Candidate
  ipcMain.on(
    'signaling-candidate',
    (_event, data: { clientId: string; candidate: RTCIceCandidateInit }) => {
      const client = clients.get(data.clientId)
      if (client && client.readyState === WebSocket.OPEN) {
        client.send(
          JSON.stringify({
            type: 'candidate',
            candidate: data.candidate
          })
        )
      }
    }
  )
}

/**
 * 启动信令服务器
 */
function startServer(): { success: boolean; address?: string; error?: string } {
  if (httpServer) {
    return { success: true, address: getServerAddress() }
  }

  try {
    const port = 8765

    httpServer = http.createServer((_req, res) => {
      // 提供简单的客户端 HTML 页面
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end(getViewerHtml())
    })

    wss = new WebSocketServer({ server: httpServer })

    wss.on('connection', (ws: WebSocket) => {
      const clientId = `client_${++clientIdCounter}`
      clients.set(clientId, ws)

      console.log('[信令服务器] 新客户端连接:', clientId)
      notifyStatusUpdate()

      ws.on('message', (message: Buffer) => {
        try {
          const data = JSON.parse(message.toString())
          handleClientMessage(clientId, data)
        } catch (e) {
          console.error('[信令服务器] 解析消息失败:', e)
        }
      })

      ws.on('close', () => {
        clients.delete(clientId)
        console.log('[信令服务器] 客户端断开:', clientId)
        notifyStatusUpdate()

        // 通知渲染器客户端断开
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('signaling-client-disconnected', { clientId })
        }
      })

      ws.on('error', (err) => {
        console.error('[信令服务器] 客户端错误:', clientId, err.message)
        clients.delete(clientId)
        notifyStatusUpdate()
      })

      // 发送欢迎消息，告知客户端它的 ID
      ws.send(
        JSON.stringify({
          type: 'welcome',
          clientId
        })
      )
    })

    httpServer.listen(port, () => {
      const address = getServerAddress()
      console.log('[信令服务器] 启动成功:', address)
      notifyStatusUpdate()
    })

    return { success: true, address: getServerAddress() }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error)
    console.error('[信令服务器] 启动失败:', errorMessage)
    return { success: false, error: errorMessage }
  }
}

/**
 * 停止信令服务器
 */
function stopServer(): void {
  // 关闭所有客户端连接
  clients.forEach((ws, clientId) => {
    try {
      ws.close()
    } catch {
      console.warn('[信令服务器] 关闭客户端失败:', clientId)
    }
  })
  clients.clear()

  if (wss) {
    wss.close()
    wss = null
  }

  if (httpServer) {
    httpServer.close()
    httpServer = null
  }

  console.log('[信令服务器] 已停止')
  notifyStatusUpdate()
}

/**
 * 获取服务器地址
 */
function getServerAddress(): string {
  const ip = getLocalIP()
  return `http://${ip}:8765`
}

/**
 * 通知渲染器状态更新
 */
function notifyStatusUpdate(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return

  mainWindow.webContents.send('signaling-status', {
    status: httpServer ? 'running' : 'stopped',
    address: httpServer ? getServerAddress() : '',
    clients: clients.size
  })
}

/**
 * 处理客户端消息
 */
function handleClientMessage(
  clientId: string,
  data: { type: string; [key: string]: unknown }
): void {
  if (!mainWindow || mainWindow.isDestroyed()) return

  switch (data.type) {
    case 'offer':
      // 客户端发送 Offer，转发给渲染器
      mainWindow.webContents.send('signaling-offer', {
        clientId,
        offer: data.sdp
      })
      console.log('[信令服务器] 收到 Offer 从客户端:', clientId)
      break

    case 'candidate':
      // 客户端发送 ICE Candidate，转发给渲染器
      mainWindow.webContents.send('signaling-candidate', {
        clientId,
        candidate: data.candidate
      })
      break

    case 'request-stream':
      // 客户端请求视频流，通知渲染器创建 Offer
      mainWindow.webContents.send('signaling-request-stream', { clientId })
      console.log('[信令服务器] 客户端请求视频流:', clientId)
      break

    default:
      console.log('[信令服务器] 未知消息类型:', data.type)
  }
}

/**
 * 获取观看者 HTML 页面
 */
function getViewerHtml(): string {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>SharkClient 视频流</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      background: #0a0a0f;
      color: #fff;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
    }
    .container {
      max-width: 1280px;
      width: 100%;
      padding: 20px;
    }
    h1 {
      text-align: center;
      margin-bottom: 20px;
      color: #60a5fa;
    }
    #video {
      width: 100%;
      max-width: 1280px;
      background: #1a1a2e;
      border-radius: 12px;
      aspect-ratio: 16/9;
    }
    .status {
      text-align: center;
      margin-top: 20px;
      padding: 10px 20px;
      background: rgba(96, 165, 250, 0.1);
      border-radius: 8px;
      color: #60a5fa;
    }
    .status.connected { color: #34d399; background: rgba(52, 211, 153, 0.1); }
    .status.error { color: #f87171; background: rgba(248, 113, 113, 0.1); }
    button {
      display: block;
      margin: 20px auto;
      padding: 12px 32px;
      font-size: 16px;
      background: #3b82f6;
      color: white;
      border: none;
      border-radius: 8px;
      cursor: pointer;
    }
    button:hover { background: #2563eb; }
    button:disabled { background: #4b5563; cursor: not-allowed; }
  </style>
</head>
<body>
  <div class="container">
    <h1>🦈 SharkClient 视频流</h1>
    <video id="video" autoplay playsinline muted></video>
    <div id="status" class="status">等待连接...</div>
    <button id="connectBtn" onclick="connect()">连接视频流</button>
  </div>

  <script>
    const video = document.getElementById('video');
    const status = document.getElementById('status');
    const connectBtn = document.getElementById('connectBtn');

    let ws = null;
    let pc = null;
    let clientId = null;

    function updateStatus(text, type = '') {
      status.textContent = text;
      status.className = 'status ' + type;
    }

    async function connect() {
      connectBtn.disabled = true;
      updateStatus('正在连接...');

      try {
        // 连接 WebSocket
        const wsUrl = 'ws://' + location.host;
        ws = new WebSocket(wsUrl);

        ws.onopen = () => {
          updateStatus('WebSocket 已连接，等待视频流...');
        };

        ws.onmessage = async (event) => {
          const data = JSON.parse(event.data);
          await handleSignalingMessage(data);
        };

        ws.onerror = (err) => {
          updateStatus('WebSocket 错误', 'error');
          console.error('WebSocket error:', err);
        };

        ws.onclose = () => {
          updateStatus('连接已断开', 'error');
          connectBtn.disabled = false;
          if (pc) {
            pc.close();
            pc = null;
          }
        };

      } catch (err) {
        updateStatus('连接失败: ' + err.message, 'error');
        connectBtn.disabled = false;
      }
    }

    async function handleSignalingMessage(data) {
      switch (data.type) {
        case 'welcome':
          clientId = data.clientId;
          console.log('Client ID:', clientId);
          // 创建 PeerConnection 并请求视频流
          await createPeerConnection();
          break;

        case 'offer':
          // 服务端发送的 Offer
          if (pc) {
            await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            ws.send(JSON.stringify({ type: 'answer', sdp: answer }));
          }
          break;

        case 'answer':
          // 收到 Answer（当客户端主动发起时）
          if (pc && pc.signalingState === 'have-local-offer') {
            await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
          }
          break;

        case 'candidate':
          if (pc && data.candidate) {
            await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
          }
          break;
      }
    }

    async function createPeerConnection() {
      pc = new RTCPeerConnection({
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' }
        ]
      });

      pc.ontrack = (event) => {
        console.log('收到视频轨道');
        video.srcObject = event.streams[0];
        updateStatus('视频流已连接', 'connected');
      };

      pc.onicecandidate = (event) => {
        if (event.candidate && ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({
            type: 'candidate',
            candidate: event.candidate
          }));
        }
      };

      pc.onconnectionstatechange = () => {
        console.log('连接状态:', pc.connectionState);
        if (pc.connectionState === 'connected') {
          updateStatus('已连接', 'connected');
        } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
          updateStatus('连接断开', 'error');
        }
      };

      // 请求服务端发送视频流
      ws.send(JSON.stringify({ type: 'request-stream' }));
    }
  </script>
</body>
</html>`
}

/**
 * 清理资源
 */
export function cleanupSignalingServer(): void {
  stopServer()
  mainWindow = null
}
