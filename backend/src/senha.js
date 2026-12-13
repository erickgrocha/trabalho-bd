import { scrypt, randomBytes, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const scryptAsync = promisify(scrypt)
const TAMANHO_HASH = 64

// Formato guardado no banco: "salt:hash", os dois em hex.
// O salt (em hex) entra no scrypt como texto, igual ao gerar-seed.mjs,
// para as senhas dos clientes do seed também funcionarem no login.
export async function gerarHash(senha) {
  const salt = randomBytes(16).toString('hex')
  const hash = await scryptAsync(senha, salt, TAMANHO_HASH)
  return `${salt}:${hash.toString('hex')}`
}

export async function conferirSenha(senha, hashDoBanco) {
  const [salt, hashHex] = hashDoBanco.split(':')
  if (!salt || !hashHex) return false

  const esperado = Buffer.from(hashHex, 'hex')
  if (esperado.length !== TAMANHO_HASH) return false

  const calculado = await scryptAsync(senha, salt, TAMANHO_HASH)
  // timingSafeEqual leva o mesmo tempo acertando ou errando, então
  // não dá para descobrir o hash medindo o tempo da resposta.
  return timingSafeEqual(calculado, esperado)
}
