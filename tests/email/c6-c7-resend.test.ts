import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { clasificarErrorResend } from '../../src/lib/email/providers/resend'

describe('C6/C7 — clasificación de errores Resend', () => {
  it('rate_limit_exceeded (por error.name) es reintentable', () => {
    const resultado = clasificarErrorResend(429, 'Too many requests', 'rate_limit_exceeded')

    assert.equal(resultado.ok, false)
    if (!resultado.ok) {
      assert.equal(resultado.reintentable, true)
      assert.ok(resultado.motivo.includes('rate_limit_exceeded'))
    }
  })

  it('daily_quota_exceeded (por error.name) es reintentable', () => {
    const resultado = clasificarErrorResend(429, 'Daily quota exceeded', 'daily_quota_exceeded')

    assert.ok(!resultado.ok && resultado.reintentable)
  })

  it('monthly_quota_exceeded (por error.name) es permanente aunque el status sea 429', () => {
    const resultado = clasificarErrorResend(429, 'Monthly quota exceeded', 'monthly_quota_exceeded')

    assert.ok(!resultado.ok && !resultado.reintentable)
  })

  it('sin nombre: 5xx reintentable, 4xx permanente, sin status reintentable', () => {
    const cincoCeroCero = clasificarErrorResend(500, 'server')
    const cuatroCeroCero = clasificarErrorResend(400, 'bad request')
    const sinStatus = clasificarErrorResend(null, 'network down')

    assert.ok(!cincoCeroCero.ok && cincoCeroCero.reintentable)
    assert.ok(!cuatroCeroCero.ok && !cuatroCeroCero.reintentable)
    assert.ok(!sinStatus.ok && sinStatus.reintentable)
  })

  it('resume sólo las cabeceras x-ratelimit-* en el motivo (C7)', () => {
    const resultado = clasificarErrorResend(429, 'slow down', 'rate_limit_exceeded', {
      'x-ratelimit-limit': '10',
      'x-ratelimit-remaining': '0',
      'x-ratelimit-reset': '1765000000',
      'x-secret-header': 'no-debe-aparecer',
    })

    assert.ok(!resultado.ok)
    assert.ok(resultado.motivo.includes('x-ratelimit-limit=10'))
    assert.ok(resultado.motivo.includes('x-ratelimit-remaining=0'))
    assert.ok(resultado.motivo.includes('x-ratelimit-reset=1765000000'))
    assert.ok(!resultado.motivo.includes('no-debe-aparecer'))
  })

  it('el motivo queda acotado a 300 caracteres', () => {
    const resultado = clasificarErrorResend(500, 'x'.repeat(500), null, null)

    assert.ok(!resultado.ok)
    assert.ok(resultado.motivo.length <= 300, `tenía ${resultado.motivo.length}`)
  })
})
