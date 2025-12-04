import { resolve } from 'path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import vue from '@vitejs/plugin-vue'
import { nodePolyfills } from 'vite-plugin-node-polyfills'
import { copyFileSync, mkdirSync, existsSync } from 'fs'

// 复制 proto 文件到输出目录
function copyProtoPlugin() {
  return {
    name: 'copy-proto',
    closeBundle() {
      const srcPath = resolve(__dirname, 'src/main/proto')
      const destPath = resolve(__dirname, 'out/main/proto')

      if (!existsSync(destPath)) {
        mkdirSync(destPath, { recursive: true })
      }

      const protoFile = 'messages.proto'
      if (existsSync(resolve(srcPath, protoFile))) {
        copyFileSync(resolve(srcPath, protoFile), resolve(destPath, protoFile))
        console.log('[Build] Copied proto file to output')
      }
    }
  }
}

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin(), copyProtoPlugin()]
  },
  preload: {
    plugins: [externalizeDepsPlugin()]
  },
  renderer: {
    define: {
      global: 'globalThis'
    },
    server: {
      port: 9080,
      strictPort: false
    },
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src')
      }
    },
    plugins: [
      vue(),
      nodePolyfills({
        include: ['crypto', 'buffer', 'stream', 'util'],
        globals: {
          Buffer: true,
          global: true,
          process: true
        },
        protocolImports: true
      })
    ]
  }
})
