<p align="center">
  <img src="https://mint.club/logo.png" alt="Mint Club" width="80" />
</p>

<h1 align="center">Mint Club V2 SDK</h1>

<p align="center">
  The TypeScript SDK for creating, trading, and managing assets on the <a href="https://mint.club">Mint Club</a> bonding curve protocol.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@mint.club/v2-sdk"><img src="https://img.shields.io/npm/v/%40mint.club%2Fv2-sdk.svg?style=flat-square&label=npm" alt="npm" /></a>
  <a href="https://www.npmjs.com/package/@mint.club/v2-sdk"><img src="https://img.shields.io/npm/dm/%40mint.club%2Fv2-sdk.svg?style=flat-square&label=downloads" alt="downloads" /></a>
  <a href="https://packagephobia.com/result?p=%40mint.club%2Fv2-sdk"><img src="https://packagephobia.com/badge?p=%40mint.club%2Fv2-sdk" alt="install size" /></a>
  <a href="https://github.com/Steemhunt/mint.club-v2-sdk"><img src="https://img.shields.io/github/stars/Steemhunt/mint.club-v2-sdk?style=flat-square&logo=github" alt="GitHub" /></a>
  <a href="https://opensource.org/license/bsd-3-clause"><img src="https://img.shields.io/badge/License-BSD--3--Clause-blue.svg?style=flat-square" alt="BSD-3-Clause" /></a>
</p>

---

## What is Mint Club V2?

[Mint Club V2](https://mint.club) is a permissionless bonding curve protocol. Launch tokens backed by any reserve asset (HUNT, ETH, USDC, …) with automated pricing — no liquidity pool required. The protocol handles minting, burning, and price discovery through audited smart contracts.

This SDK is the canonical TypeScript client for the protocol. Use it from Node.js, browsers, or any JavaScript runtime.

→ Full docs: **[sdk.mint.club](https://sdk.mint.club)**

---

## Install

Version 2 moved the SDK from `mint.club-v2-sdk` to the official Mint Club scope. Use `@mint.club/v2-sdk` for all new installations.

```bash
npm install @mint.club/v2-sdk
# or
yarn add @mint.club/v2-sdk
# or
bun add @mint.club/v2-sdk
```

The optional `@mint.club/v2-sdk/node` entry point initializes a DOM with jsdom. Use Node.js 20.19+ on the 20.x line, 22.12+ on the 22.x line, or 24+. For development, run `nvm use` in the repository root.

## Quick Start

```ts
import { mintclub } from '@mint.club/v2-sdk';

// Read token state without connecting a wallet.
const signet = mintclub.network('base').token('SIGNET');
const [details, nextMintPrice] = await Promise.all([
  signet.getDetail(),
  signet.getPriceForNextMint(),
]);

// Resolve the current USD price and its quote path.
const { usdRate, path } = await mintclub.network('base').token('HUNT').getUsdRate();
```

For trusted Node.js environments, configure a private key after selecting the network. Never expose a private key in browser code.

```ts
import { mintclub, wei } from '@mint.club/v2-sdk';

const serverToken = mintclub
  .network('base')
  .withPrivateKey(process.env.PRIVATE_KEY as `0x${string}`)
  .token('SIGNET');

const serverAmount = wei(100, await serverToken.getDecimals());
await serverToken.buy({ amount: serverAmount, slippage: 1 });
```

Browser applications should pass a viem wallet client from their wallet integration to `mintclub.withWalletClient()`. See the [getting started guide](https://sdk.mint.club/docs/getting-started) for a complete example.

## Independent SDK instances

Use `new MintClubSDK()` when a server or application manages multiple wallets. Each root owns one wallet and its RPC clients; its network, token, airdrop, lockup, staking, and pricing helpers use that same context. Configure separate roots for separate users instead of changing the exported `mintclub` singleton between concurrent requests.

```ts
import { MintClubSDK } from '@mint.club/v2-sdk';

const sdk = new MintClubSDK().withPublicClient(publicClient);
const token = sdk.network('base').withPrivateKey(privateKey).token('SIGNET');
```

The existing `mintclub` and global contract exports still share the default context. Network handles retain their selected chain, and private-key writes use that chain's configured RPC.

A submitted transaction can still be pending after receipt monitoring times out. `onError` receives `transactionHash` and `status: 'unconfirmed'` for an unconfirmed outcome, or `status: 'reverted'` for a mined failure. Check that hash before deciding whether to retry; the SDK never automatically resends. Successful receipts still go to `onSuccess`, and unsuccessful writes still return `undefined`.

## Token metadata

Save Mint Club metadata after the token creation receipt succeeds. Keep selected image `File` objects in your application until then; uploading NFT metadata to IPFS before deployment remains a separate operation.

Given your connected creator `walletClient`, selected `logoFile`, and token `createParams`:

```ts
const token = mintclub.withWalletClient(walletClient).network('base').token('MY_TOKEN');
const receipt = await token.create(createParams);
if (receipt?.status !== 'success') throw new Error('Token creation did not succeed');

const message = await token.getMetadataSignatureMessage();
const signature = await walletClient.signMessage({ account: walletClient.account!, message });
await token.createMintClubMetadata({
  logo: logoFile,
  website: 'https://example.com',
  message,
  signature,
});
```

Both metadata methods send a signed `PUT` with your supplied `message` and `signature`, plus the connected wallet address. Build the message with `getMetadataSignatureMessage()` and sign it with that same wallet. It identifies mint.club, the metadata action, the token, the chain, the wallet, and a ten-minute validity window. A signature may be reused for the same token and wallet during that window; metadata field values are not bound to the signature. Initial metadata clears unspecified fields, including any historical placeholder links. Later `updateMintClubMetadata` calls preserve omitted fields; empty strings and null images clear fields. Set `externalDexUrl: ''` to remove an existing DEX link.

**Version 3 migration:** `createMintClubMetadata` no longer sends an anonymous POST or works before deployment, and now requires the same `message` and `signature` parameters as `updateMintClubMetadata`. Existing `updateMintClubMetadata` callers still pass `message` and `signature`, but must use `getMetadataSignatureMessage()` instead of an arbitrary message. Generate and sign a fresh message when the previous one expires. If saving fails after deployment, retain the metadata inputs and retry the metadata call without creating the token again. Metadata requests use native `fetch`, `FormData`, and `File` (available in modern browsers and Node.js 20+).

---

## Features

| | |
|---|---|
| **Bonding curves** | Create, buy, sell, estimate, and inspect ERC-20 and ERC-1155 assets |
| **Wallet integration** | Use viem wallet clients, injected wallets, or a server-side private key |
| **Airdrops** | Create and claim Merkle airdrops with IPFS-backed allowlists |
| **Lockups and staking** | Create token lockups and interact with staking pools |
| **Wrapped-native Zap** | Buy with or sell to the native asset when the reserve is its wrapped token |
| **USD pricing** | Resolve token prices through bonding curves and supported price providers |
| **IPFS and metadata** | Upload and resolve asset metadata and airdrop lists |

## Supported Networks

The SDK accepts a chain ID or the lowercase network key shown below.

| Environment | Network keys |
|---|---|
| Mainnet | `ethereum`, `base`, `optimism`, `arbitrum`, `polygon`, `bnbchain`, `avalanche`, `kaia`, `cyber`, `shibarium`, `unichain`, `zora`, `apechain`, `hashkey`, `robinhood`, `elysium` |
| Testnet | `sepolia`, `basesepolia`, `avalanchefuji`, `cybertestnet`, `puppynet` |

Contract availability differs by feature and network. Use `getMintClubContractAddress()` or the [contract repository](https://github.com/Steemhunt/mint.club-v2-contract) when you need a specific deployment.

---

## Development

```bash
npm install
npm run typecheck
npm test
npm run build
```

Integration tests that require credentials (`PRIVATE_KEY`, `FILEBASE_API_KEY`) are auto-skipped when the env var is not set.

### Releasing

1. Bump the version on `main` or merge a version bump from a pull request. Use `npm version <major|minor|patch> --no-git-tag-version` to update `package.json` and `package-lock.json`.
2. From an up-to-date `main`, run `npm run release` (`npm run release -- --dry-run` previews it). The script checks the working tree, runs `typecheck` and `build`, publishes `@mint.club/v2-sdk` to npm and then pushes the `vX.Y.Z` tag.
3. The tag push runs the [Release workflow](.github/workflows/release.yml), which verifies the npm publish and creates the GitHub release. If GitHub lists no pull requests, the workflow uses the bullets in `.github/releases/vX.Y.Z.md` when present, or commit subjects since the previous tag.

---

## Links

| | |
|---|---|
| **App** | [mint.club](https://mint.club) |
| **SDK docs** | [sdk.mint.club](https://sdk.mint.club) |
| **Protocol docs** | [docs.mint.club](https://docs.mint.club) |
| **Contracts** | [Steemhunt/mint.club-v2-contract](https://github.com/Steemhunt/mint.club-v2-contract) |
| **CLI and MCP** | [Steemhunt/mint.club-v2-ai](https://github.com/Steemhunt/mint.club-v2-ai) |
| **Community** | [OnChat](https://onchat.sebayaki.com/mintclub) |
| **X / Twitter** | [@MintClubPro](https://twitter.com/MintClubPro) |

## License

BSD-3-Clause — built with 🏗️ by [Hunt Town](https://hunt.town)
