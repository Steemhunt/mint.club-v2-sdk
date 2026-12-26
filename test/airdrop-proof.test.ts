import { afterEach, expect, mock, spyOn, test } from 'bun:test';
import { MerkleTree } from 'merkletreejs';
import { keccak256 } from 'viem';
import { Airdrop, EMPTY_ROOT } from '../src/helpers/AirdropHelper';
import { Client } from '../src/helpers/ClientHelper';
import { airdropContract } from '../src/contracts';
import { api, baseFetcher } from '../src/utils/api';

const CID = 'bafybeie6bnl6ofbjpfclbwkv7bkey4ugloc4c6dt7j72rz3wxpgjpyrwiq';
const WALLETS = [
  '0x1111111111111111111111111111111111111111',
  '0x2222222222222222222222222222222222222222',
  '0x3333333333333333333333333333333333333333',
] as const;
const tree = new MerkleTree(
  WALLETS.map((address) => keccak256(address)),
  keccak256,
  { sortPairs: true },
);
afterEach(() => mock.restore());

function airdrop(ipfsCID = CID) {
  const helper = new Airdrop(8453);
  spyOn(helper, 'getAirdropById').mockResolvedValue({ ipfsCID, merkleRoot: tree.getHexRoot() } as any);
  return helper;
}

test('whitelist lookup generates bytes32 sibling hashes for the requested account', async () => {
  const helper = airdrop();
  spyOn(api, 'get').mockResolvedValue([...WALLETS]);
  const read = mock(async (params: any) => tree.verify(params.args[2], keccak256(params.args[1]), tree.getHexRoot()));
  spyOn(airdropContract, 'network').mockReturnValue({ read } as any);
  expect(await helper.getIsWhitelisted(1, WALLETS[1])).toBe(true);
  expect(read.mock.calls[0][0].args[2]).toEqual(tree.getHexProof(keccak256(WALLETS[1])));
  expect(await helper.getIsWhitelisted(1, '0x4444444444444444444444444444444444444444')).toBe(false);
});

test('claims use the connected account proof and IPFS fallback retains the same tree', async () => {
  const helper = airdrop();
  spyOn(Client.prototype, 'account').mockResolvedValue(WALLETS[2]);
  spyOn(api, 'get').mockRejectedValue(new Error('API unavailable'));
  spyOn(baseFetcher, 'get').mockResolvedValue([...WALLETS]);
  const write = mock(async () => ({ status: 'success' }));
  spyOn(airdropContract, 'network').mockReturnValue({ write } as any);
  await helper.claimAirdrop({ airdropId: 1 });
  expect(write.mock.calls[0][0].args).toEqual([1n, tree.getHexProof(keccak256(WALLETS[2]))]);
});

test('public airdrops use an empty proof without fetching an empty CID or connecting a wallet', async () => {
  const helper = airdrop();
  spyOn(helper, 'getAirdropById').mockResolvedValue({ ipfsCID: '', merkleRoot: EMPTY_ROOT } as any);
  const fetch = spyOn(api, 'get');
  const account = spyOn(Client.prototype, 'account');
  const write = mock(async () => ({ status: 'success' }));
  spyOn(airdropContract, 'network').mockReturnValue({ write } as any);
  expect(await helper.getMerkleProof(1)).toEqual([]);
  await helper.claimAirdrop({ airdropId: 1 });
  expect(write.mock.calls[0][0].args).toEqual([1n, []]);
  expect(fetch).not.toHaveBeenCalled();
  expect(account).not.toHaveBeenCalled();
});

test('whitelist checks the primary API and each gateway against the on-chain root', async () => {
  const primary = spyOn(api, 'get').mockResolvedValue([WALLETS[0]]);
  const gateways = spyOn(baseFetcher, 'get')
    .mockResolvedValueOnce(['invalid address'])
    .mockRejectedValueOnce(new Error('timeout'))
    .mockResolvedValueOnce([...WALLETS]);

  expect(await airdrop(`${CID}?private=1#fragment`).getMerkleProof(1, WALLETS[0])).toEqual(
    tree.getHexProof(keccak256(WALLETS[0])),
  );
  expect(primary).toHaveBeenCalledWith(`ipfs/whitelist?cid=${CID}`, { timeout: 5000 });
  expect(gateways.mock.calls.map(([url]) => url)).toEqual([
    `https://ipfs.filebase.io/ipfs/${CID}`,
    `https://gateway.pinata.cloud/ipfs/${CID}`,
    `https://ipfs.io/ipfs/${CID}`,
  ]);
});

test('whitelist rejects mismatched roots and refuses to fetch non-CID locations', async () => {
  const primary = spyOn(api, 'get').mockRejectedValue(new Error('API unavailable'));
  const gateways = spyOn(baseFetcher, 'get').mockResolvedValue([WALLETS[0]]);
  for (const uri of ['https://example.com/private', `${CID}/list.json`]) {
    await expect(airdrop(uri).getMerkleProof(1, WALLETS[0])).rejects.toThrow();
  }
  expect(primary).not.toHaveBeenCalled();
  expect(gateways).not.toHaveBeenCalled();
  await expect(airdrop().getMerkleProof(1, WALLETS[0])).rejects.toThrow('No IPFS gateway');
  expect(gateways).toHaveBeenCalledTimes(3);
});
