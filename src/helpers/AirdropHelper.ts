import { MerkleTree } from 'merkletreejs';
import { isAddress, keccak256 } from 'viem';
import { WalletNotConnectedError } from '../errors/sdk.errors';
import { Client, defaultClient } from './ClientHelper';
import { airdropContract } from '../contracts';
import { SdkSupportedChainIds } from '../exports';
import { CreateAirdropParams } from '../types/airdrop.types';
import { WriteTransactionCallbacks } from '../types/transactions.types';
import { api } from '../utils/api';
import { getIpfsJson, ipfsPath } from '../utils/ipfs';

export const EMPTY_ROOT = '0x0000000000000000000000000000000000000000000000000000000000000000';

export class Airdrop {
  protected chainId: SdkSupportedChainIds;

  constructor(
    chainId: SdkSupportedChainIds,
    protected clientHelper: Client = defaultClient,
  ) {
    this.chainId = chainId;
  }

  public getTotalAirdropCount() {
    return airdropContract.network(this.chainId, this.clientHelper).read({
      functionName: 'distributionCount',
    });
  }

  public async getAirdropById(airdropId: number) {
    const [
      token,
      isERC20,
      walletCount,
      claimCount,
      amountPerClaim,
      startTime,
      endTime,
      owner,
      refundedAt,
      merkleRoot,
      title,
      ipfsCID,
    ] = await airdropContract.network(this.chainId, this.clientHelper).read({
      functionName: 'distributions',
      args: [BigInt(airdropId)],
    });

    return {
      token,
      isERC20,
      walletCount,
      claimCount,
      amountPerClaim,
      startTime,
      endTime,
      owner,
      refundedAt,
      merkleRoot,
      title,
      ipfsCID,
    };
  }

  public getAmountClaimed(airdropId: number) {
    return airdropContract.network(this.chainId, this.clientHelper).read({
      functionName: 'getAmountClaimed',
      args: [BigInt(airdropId)],
    });
  }

  public getAmountLeft(airdropId: number) {
    return airdropContract.network(this.chainId, this.clientHelper).read({
      functionName: 'getAmountLeft',
      args: [BigInt(airdropId)],
    });
  }

  public getAirdropIdsByOwner(params: { owner: `0x${string}`; start?: number; end?: number }) {
    const { owner, start = 0, end = 1000 } = params;
    return airdropContract.network(this.chainId, this.clientHelper).read({
      functionName: 'getDistributionIdsByOwner',
      args: [owner, BigInt(start), BigInt(end)],
    });
  }

  public getAirdropIdsByToken(params: { token: `0x${string}`; start?: number; end?: number }) {
    const { token, start = 0, end = 1000 } = params;
    return airdropContract.network(this.chainId, this.clientHelper).read({
      functionName: 'getDistributionIdsByToken',
      args: [token, BigInt(start), BigInt(end)],
    });
  }

  public getIsClaimed(airdropId: number, account: `0x${string}`) {
    return airdropContract.network(this.chainId, this.clientHelper).read({
      functionName: 'isClaimed',
      args: [BigInt(airdropId), account],
    });
  }

  public getIsWhitelistOnly(airdropId: number) {
    return airdropContract.network(this.chainId, this.clientHelper).read({
      functionName: 'isWhitelistOnly',
      args: [BigInt(airdropId)],
    });
  }

  public async getMerkleProof(airdropId: number, account?: `0x${string}`) {
    const { ipfsCID, merkleRoot } = await this.getAirdropById(airdropId);
    if (merkleRoot === EMPTY_ROOT) return [];
    const walletAddress = account ?? (await this.clientHelper.account());
    if (!walletAddress) throw new WalletNotConnectedError();

    const cid = ipfsPath(ipfsCID);
    if (cid.includes('/')) throw new Error('Invalid whitelist CID');

    const proof = (wallets: unknown) => {
      if (
        !Array.isArray(wallets) ||
        !wallets.length ||
        !wallets.every((address) => typeof address === 'string' && isAddress(address, { strict: false }))
      ) {
        throw new Error('Invalid whitelist addresses');
      }
      const tree = new MerkleTree(
        wallets.map((address) => keccak256(address)),
        keccak256,
        { sortPairs: true },
      );
      if (tree.getHexRoot().toLowerCase() !== merkleRoot.toLowerCase()) throw new Error('Whitelist root mismatch');
      return tree.getHexProof(keccak256(walletAddress)) as `0x${string}`[];
    };

    try {
      return proof(await api.get(`ipfs/whitelist?cid=${cid}`, { timeout: 5000 }));
    } catch {
      return getIpfsJson(cid, proof);
    }
  }

  public async getIsWhitelisted(airdropId: number, account: `0x${string}`) {
    const { merkleRoot } = await this.getAirdropById(airdropId);

    if (merkleRoot === EMPTY_ROOT) return Promise.resolve(true);

    return airdropContract.network(this.chainId, this.clientHelper).read({
      functionName: 'isWhitelisted',
      args: [BigInt(airdropId), account, await this.getMerkleProof(airdropId, account)],
    });
  }

  public async claimAirdrop(
    params: {
      airdropId: number;
    } & WriteTransactionCallbacks,
  ) {
    const { airdropId } = params;

    return airdropContract.network(this.chainId, this.clientHelper).write({
      ...params,
      functionName: 'claim',
      args: [BigInt(airdropId), await this.getMerkleProof(airdropId)],
    });
  }

  public createAirdrop(params: CreateAirdropParams & WriteTransactionCallbacks) {
    const { token, isERC20, amountPerClaim, walletCount, startTime, endTime, merkleRoot, title, ipfsCID } = params;

    return airdropContract.network(this.chainId, this.clientHelper).write({
      ...params,
      functionName: 'createDistribution',
      args: [token, isERC20, amountPerClaim, walletCount, startTime, endTime, merkleRoot, title, ipfsCID],
    });
  }

  public cancelAirdrop(
    params: {
      airdropId: number;
    } & WriteTransactionCallbacks,
  ) {
    const { airdropId } = params;

    return airdropContract.network(this.chainId, this.clientHelper).write({
      ...params,
      functionName: 'refund',
      args: [BigInt(airdropId)],
    });
  }
}
