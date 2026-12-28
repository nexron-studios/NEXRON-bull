import { createSocket } from 'node:dgram'
import { networkInterfaces, type NetworkInterfaceInfo } from 'node:os'

/** Discard: nothing listens there, the sleeping network card only looks for the pattern. */
const WAKE_PORT = 9
const MAC_REPEATS = 16

/** Six 0xFF, then the MAC sixteen times: what a network card in standby wakes up for. */
export const magicPacketOf = (mac: string): Buffer => {
  const address = Buffer.from(mac.replace(/[:-]/g, ''), 'hex')
  return Buffer.concat([Buffer.alloc(6, 0xff), ...Array<Buffer>(MAC_REPEATS).fill(address)])
}

const octetsOf = (address: string): number[] => address.split('.').map(Number)

/**
 * The broadcast address of every local network. 255.255.255.255 would leave through one adapter
 * only, on a server with Tailscale often the wrong one; a tunnel (/32) has no neighbours to wake.
 */
export const broadcastsOf = (adapters: NodeJS.Dict<NetworkInterfaceInfo[]>): string[] =>
  Object.values(adapters)
    .flatMap((addresses) => addresses ?? [])
    .filter(
      ({ family, internal, netmask }) =>
        family === 'IPv4' && !internal && netmask !== '255.255.255.255'
    )
    .map(({ address, netmask }) => {
      const mask = octetsOf(netmask)
      return octetsOf(address)
        .map((octet, index) => octet | (~mask[index] & 0xff))
        .join('.')
    })

const sendTo = (packet: Buffer, address: string): Promise<void> =>
  new Promise((resolve, reject) => {
    const socket = createSocket('udp4')
    const finish = (error: Error | null) => {
      socket.close()
      if (error) reject(error)
      else resolve()
    }
    socket.once('error', finish)
    socket.bind(() => {
      socket.setBroadcast(true)
      socket.send(packet, WAKE_PORT, address, finish)
    })
  })

/** Wakes a machine in the same network; nothing answers, so only the sending can fail. */
export const sendWake = async (mac: string): Promise<void> => {
  const packet = magicPacketOf(mac)
  const sent = await Promise.allSettled(
    broadcastsOf(networkInterfaces()).map((address) => sendTo(packet, address))
  )
  if (!sent.some(({ status }) => status === 'fulfilled'))
    throw new Error('no local network took the wake signal')
}
