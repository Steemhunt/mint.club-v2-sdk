import { afterEach, expect, mock, spyOn, test } from 'bun:test';
import { ERC1155 } from '../src/helpers/ERC1155Helper';
import { baseFetcher } from '../src/utils/api';

const CID = 'bafybeie6bnl6ofbjpfclbwkv7bkey4ugloc4c6dt7j72rz3wxpgjpyrwiq';
const image = 'ipfs://bafkreibkpdyum5elc2bemps43intm2fo5et25gwvdcdrxrghlstcdgtsya';

afterEach(() => mock.restore());

function nft(uri: string) {
  const helper = new ERC1155({ chainId: 8453, symbolOrAddress: '0x1111111111111111111111111111111111111111' });
  spyOn(helper, 'getMetadataUri').mockResolvedValue(uri);
  return helper;
}

test('metadata retries errors and invalid images without forwarding queries or rewriting the image', async () => {
  const get = spyOn(baseFetcher, 'get')
    .mockRejectedValueOnce(new Error('429'))
    .mockResolvedValueOnce({ image: 'javascript:alert(1)' })
    .mockResolvedValueOnce({ image });
  const path = `${CID}/my%20folder/0.json`;
  expect(await nft(`ipfs://${path}?private=1#fragment`).getImageUri()).toBe(image);
  expect(get.mock.calls.map(([url]) => url)).toEqual([
    `https://ipfs.filebase.io/ipfs/${path}`,
    `https://gateway.pinata.cloud/ipfs/${path}`,
    `https://ipfs.io/ipfs/${path}`,
  ]);
  for (const [, options] of get.mock.calls) {
    expect(options).toEqual({ timeout: 5000, credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error' });
  }
});

test('bare CIDs and public IPFS URLs stop at the first valid response', async () => {
  const get = spyOn(baseFetcher, 'get').mockResolvedValue({ image });
  for (const uri of [CID, `https://ipfs.io/ipfs/${CID}?private=1`]) {
    expect(await nft(uri).getImageUri()).toBe(image);
  }
  expect(get.mock.calls.map(([url]) => url)).toEqual(Array(2).fill(`https://ipfs.filebase.io/ipfs/${CID}`));
});

test('ordinary metadata URLs are never sent to public gateways', async () => {
  const uri = 'https://example.com/data.json?signature=1';
  const get = spyOn(baseFetcher, 'get').mockResolvedValueOnce({ image }).mockRejectedValueOnce(new Error('timeout'));
  expect(await nft(uri).getImageUri()).toBe(image);
  await expect(nft(uri).getImageUri()).rejects.toThrow('timeout');
  expect(get.mock.calls.map(([url]) => url)).toEqual([uri, uri]);
});

test('invalid IPFS paths do not trigger any requests', async () => {
  const get = spyOn(baseFetcher, 'get').mockResolvedValue({ image });
  for (const uri of [
    'ipfs://invalid',
    `https://ipfs.io/ipfs/${CID}/%2e%2e/private`,
    `ipfs://${CID}/%2e%2e/private`,
    `ipfs://${CID}/a%2fb`,
    'file:///metadata',
  ]) {
    await expect(nft(uri).getImageUri()).rejects.toThrow();
  }
  expect(get).not.toHaveBeenCalled();
});
