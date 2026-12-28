import assert from 'node:assert/strict'
import type { NetworkInterfaceInfo } from 'node:os'
import { describe, it } from 'node:test'
import { broadcastsOf, magicPacketOf } from '../wake.ts'

const adapter = (address: string, netmask: string, internal = false): NetworkInterfaceInfo[] => [
  { address, netmask, internal, family: 'IPv4', mac: '00:00:00:00:00:00', cidr: null }
]

describe('magicPacketOf', () => {
  it('should hold six 0xff and the address sixteen times', () => {
    const packet = magicPacketOf('02-00-00-AA-BB-CC')

    assert.equal(packet.toString('hex'), 'f'.repeat(12) + '020000aabbcc'.repeat(16))
  })
})

describe('broadcastsOf', () => {
  it('should reach every local network but no tunnel and not itself', () => {
    const broadcasts = broadcastsOf({
      Ethernet: adapter('192.168.1.55', '255.255.255.0'),
      Office: adapter('10.1.17.4', '255.255.240.0'),
      Tailscale: adapter('100.64.0.1', '255.255.255.255'),
      Loopback: adapter('127.0.0.1', '255.0.0.0', true)
    })

    assert.deepEqual(broadcasts, ['192.168.1.255', '10.1.31.255'])
  })
})
