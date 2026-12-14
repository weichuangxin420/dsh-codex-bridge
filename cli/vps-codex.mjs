#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { stdin } from 'node:process'
import { names, target } from './transport.mjs'
import { probe } from './session.mjs'
import { terminal, clean, describe } from './terminal.mjs'
import pkg from './package.json' with { type: 'json' }

const help = [
  'VPS Codex ' + pkg.version,
  '',
  '  vps-codex [codex|dsh|antigravity] [选项]',
  '  vps-codex doctor [引擎] [-H SSH别名 -C /项目路径]',
  '',
  '  -C, --cwd 目录       本机工作目录；连接 VPS 时为远程工作区绝对路径',
  '  -H, --host 别名      用 OpenSSH 在 VPS 上启动引擎',
  '      --local 目录     云端引擎使用本地工作区，逐次审批（--mac 旧名）',
  '  -m, --model ID       由所选引擎提供的模型',
  '  -r, --resume ID      恢复指定的会话',
  '  -p, --print 文本     单次回答，- 表示从 stdin 读取，拒绝额外审批',
  '      --json           配合 -p 输出逐行 JSON 事件',
  '  -v, --version        显示版本',
  '  -h, --help           显示帮助',
  '',
  '  vps-codex                    进入对话，/help 查看 /use、/review 等命令',
  '  vps-codex dsh -H dev -C /srv/app',
  '  vps-codex agy -p "概括这个项目"',
  '  vps-codex codex -H dev --local .',
  '  vps-codex dsh -H dev --local .',
  '  连接 -H 时省略 -C 和 --local 会使用本地当前目录作为工作区。',
].join('\n')

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      cwd: { type: 'string', short: 'C' }, host: { type: 'string', short: 'H' },
      print: { type: 'string', short: 'p' }, json: { type: 'boolean' },
      model: { type: 'string', short: 'm' }, resume: { type: 'string', short: 'r' },
      local: { type: 'string' }, mac: { type: 'string' }, help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
    },
  })
  if (values.help) return console.log(help)
  if (values.version) return console.log(pkg.version)
  const doctor = positionals[0] === 'doctor'
  if (doctor) positionals.shift()
  if (positionals.length > 1) throw new Error('请只指定一个引擎，消息使用 -p')
  const agent = positionals[0]
  if (doctor) {
    if (values.local !== undefined || values.mac !== undefined
      || values.print !== undefined || values.resume || values.model || values.json) {
      throw new Error('doctor 只接受引擎名和 -H、-C')
    }
    for (const name of agent ? [agent] : names) {
      const t = target({ ...values, agent: name })
      try {
        console.log('✓', describe(t), clean(await probe(t)))
      } catch (e) {
        console.error('✗', describe(t), clean(e.message))
        process.exitCode = 1
      }
    }
    return
  }
  const t = target({ ...values, agent })
  let prompt = values.print
  if (t.local && prompt !== undefined) throw new Error('--local 需要交互审批，请移除 -p')
  if (prompt === '-') {
    stdin.setEncoding('utf8')
    prompt = ''
    for await (const chunk of stdin) prompt += chunk
  }
  await terminal(t, prompt, values.json)
}

main().catch(e => {
  console.error('vps-codex · ' + clean(e.message))
  process.exitCode = 1
})
