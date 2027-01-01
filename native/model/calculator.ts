// The original keypad uses % for remainder. Only numeric tokens reach the evaluator.
const operators = '+-*/%'
const raw: Record<string, string> = { '×': '*', '÷': '/', '−': '-', Enter: '=', Backspace: '←', Delete: 'C', Escape: 'C' }
const symbols: Record<string, string> = { '*': '×', '/': '÷', '-': '−' }
const limit = 48

export type Calculator = { input: string, expression: string, result: string, error: string }
export function emptyCalculator(): Calculator {
  return { input: '', expression: '', result: '', error: '' }
}
export function pretty(input: string) {
  return input.replace(/[+\-*/%]/g, (op, index) => {
    const symbol = symbols[op] || op
    return !index || operators.includes(input[index - 1]!) ? symbol : ' ' + symbol + ' '
  }).trim()
}

// Exact decimal arithmetic, including fractional remainders. Round only the final
// result, with bounded input so intermediate fractions stay small.
type Fraction = { n: bigint, d: bigint }
function operate(a: Fraction, op: string, b: Fraction): Fraction {
  if ((op === '/' || op === '%') && !b.n) throw Error(op === '/' ? '不能除以 0' : '不能对 0 取余')
  if (op === '*') return {n: a.n*b.n, d: a.d*b.d}
  if (op === '/') return b.n < 0n ? {n: -a.n*b.d, d: -a.d*b.n} : {n: a.n*b.d, d: a.d*b.n}
  const left = a.n*b.d, right = b.n*a.d
  return {n: op === '%' ? left % right : op === '+' ? left + right : left - right, d: a.d*b.d}
}
function decimal({n,d}: Fraction) {
  const sign = n < 0n ? '-' : ''
  const digits = 12
  const scaled = ((n < 0n ? -n : n) * 10n**BigInt(digits) + d/2n) / d
  if (!scaled && n) throw Error('结果太小，请调整数字')
  const value = String(scaled).padStart(digits + 1, '0')
  const result = sign + value.slice(0,-digits) + '.' + value.slice(-digits)
  const text = result.replace(/0+$/, '').replace(/\.$/, '')
  if (text.length > limit) throw Error('结果太长，请分步计算')
  return text
}
export function evaluate(input: string): string {
  if (input.length > limit) throw Error('算式太长，请先按等号')
  let pos = 0
  function number(): Fraction {
    const match = /^(-?)(\d+)(?:\.(\d*))?/.exec(input.slice(pos))
    if (!match) throw Error('请把算式补完整')
    pos += match[0].length
    const fraction = match[3] || ''
    return {n: BigInt(match[1]! + match[2]! + fraction), d: 10n**BigInt(fraction.length)}
  }
  function term() {
    let value = number()
    while (pos < input.length && '*/%'.includes(input[pos]!)) {
      value = operate(value, input[pos++]!, number())
    }
    return value
  }
  let value = term()
  while (pos < input.length) {
    const op = input[pos++]!
    if (!'+-'.includes(op)) throw Error('请检查算式')
    value = operate(value, op, term())
  }
  return decimal(value)
}
export function calcKey(key: string): string {
  return Object.prototype.hasOwnProperty.call(raw,key) ? raw[key]! : (/^[0-9+*/%.\-=←Cc]$/.test(key) ? key.toUpperCase() : '')
}
export function pressKey(state: Calculator, key: string): Calculator {
  const token = calcKey(key)
  if (!token) return state
  if (token === 'C') return emptyCalculator()
  const prev = state.result || state.input
  if (token === '=') {
    if (!prev || state.result) return state
    try {
      return { input: '', expression: pretty(prev), result: evaluate(prev), error: '' }
    } catch (e) {
      return { ...state, error: (e as Error).message }
    }
  }
  let input = prev
  if (token === '←') input = prev.slice(0,-1)
  else if (operators.includes(token)) {
    if (!input || input === '-') input = token === '-' ? '-' : ''
    else if (operators.includes(input.slice(-1))) {
      // Accept 5 × −3 and 5 − −3, but let a mistyped binary sign be replaced.
      if (token === '-' && !/[+\-*/%]-$/.test(input)) input += '-'
      else input = input.replace(/[+\-*/%]-?$/, token)
    } else input += token
  } else {
    if (state.result) input = ''
    const current = input.split(/[+\-*/%]/).pop() || ''
    if (token === '.') {
      if (current.includes('.')) return state
      input += current ? '.' : '0.'
    } else input = (current === '0' ? input.slice(0,-1) : input) + token
  }
  if (input.length > limit) return { ...state, error: '算式太长，请先按等号' }
  return { ...emptyCalculator(), input }
}

export function drawInteger(low: string, high: string, sample = Math.random()) {
  const min = Number(low), max = Number(high)
  if (![low,high].every(v => /^-?\d+$/.test(v.trim()))) throw Error('请填写两个整数')
  if (min > max) throw Error('最小值不能大于最大值')
  const span = max - min + 1
  if (![min,max,span].every(Number.isSafeInteger)) throw Error('数字太大，请缩小范围')
  return min + Math.floor(sample * span)
}
