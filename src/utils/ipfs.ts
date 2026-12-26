import { Ipfs } from '../helpers/IpfsHelper';
import { baseFetcher } from './api';

const gateways = ['ipfs.filebase.io', 'gateway.pinata.cloud', 'ipfs.io'];
const timeout = 5000;

export function ipfsPath(uri: string) {
  const [cid, ...segments] = uri
    .replace(/^ipfs:\/\/(?:ipfs\/)?/i, '')
    .split(/[?#]/, 1)[0]
    .split('/');
  new Ipfs().validateIpfsHash(cid);
  const path = segments.map((part) => {
    const decoded = decodeURIComponent(part);
    if (decoded === '.' || decoded === '..' || /[\\/%?#\x00-\x1f\x7f]/.test(decoded)) {
      throw new Error('Invalid IPFS path');
    }
    return encodeURIComponent(decoded);
  });
  return [cid, ...path].join('/');
}

export async function getIpfsJson<T>(uri: string, parse: (data: unknown) => T): Promise<T> {
  if (/^https?:\/\//i.test(uri)) {
    const url = new URL(uri);
    if (url.username || url.password) throw new Error('Invalid metadata URL');
    // Keep the raw path so URL normalization cannot hide traversal segments.
    const gatewayPath = uri.match(/^https?:\/\/[^/?#]+\/ipfs\/(.*)$/i);
    if (!gateways.includes(url.host) || !gatewayPath) {
      return parse(await baseFetcher.get(uri, { timeout }));
    }
    uri = gatewayPath[1];
  }

  const path = ipfsPath(uri);
  for (const host of gateways) {
    try {
      const data = await baseFetcher.get(`https://${host}/ipfs/${path}`, {
        timeout,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        redirect: 'error',
      });
      return parse(data);
    } catch {
      // A gateway can return unusable JSON even with a successful HTTP status.
    }
  }
  throw new Error('No IPFS gateway returned valid data');
}
