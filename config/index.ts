import path from 'node:path'
import { defineConfig } from '@tarojs/cli'

export default defineConfig({
  projectName: 'home_account_book',
  date: '2026-12-03',
  designWidth: 750,
  deviceRatio: {
    640: 2.34 / 2,
    750: 1,
    828: 1.81 / 2
  },
  sourceRoot: 'src',
  // 关键：编译产物输出到 dist
  outputRoot: 'dist',
  plugins: [],
  defineConstants: {},
  // 关键：编译时将根目录 cloudfunctions 原样复制到 dist/cloudfunctions
  // 这样微信开发者工具打开 dist 时能直接识别到云函数
  copy: {
    patterns: [
      {
        from: path.resolve(__dirname, '..', 'cloudfunctions'),
        to: path.resolve(__dirname, '..', 'dist', 'cloudfunctions')
      }
    ],
    options: {}
  },
  framework: 'react',
  compiler: 'webpack5',
  cache: {
    enable: false
  },
  // 路径别名，让 @/ 指向 src/
  alias: {
    '@': path.resolve(__dirname, '..', 'src')
  },
  mini: {
    postcss: {
      pxtransform: {
        enable: true,
        config: {}
      },
      cssModules: {
        enable: false,
        config: {
          namingPattern: 'module',
          generateScopedName: '[name]__[local]___[hash:base64:5]'
        }
      }
    }
  },
  h5: {
    publicPath: '/',
    staticDirectory: 'static',
    postcss: {
      autoprefixer: {
        enable: true,
        config: {}
      },
      cssModules: {
        enable: false,
        config: {
          namingPattern: 'module',
          generateScopedName: '[name]__[local]___[hash:base64:5]'
        }
      }
    }
  }
})
