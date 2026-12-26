# Mint Club V2 SDK documentation

The documentation site for [`@mint.club/v2-sdk`](https://www.npmjs.com/package/@mint.club/v2-sdk), built with [Vocs](https://vocs.dev).

## Local development

Run `nvm use` at the repository root to select the supported Node.js version. From this directory:

```bash
npm ci
npm run dev
```

The site uses the SDK from the parent directory through a local `file:..` dependency. The checked-in npm configuration keeps that dependency linked so clean builds can resolve the SDK after `prebuild` generates its output.

## Production build

```bash
npm run build
npm run preview
```

The `prebuild` script installs and builds the parent SDK before Vocs validates the documentation examples.

## Deployment

The [HUNT docs repository](https://github.com/Steemhunt/docs) serves `sdk.mint.club` on newtown. Keep the source here and refresh the static snapshot in that repository after documentation changes. Follow the [SDK snapshot instructions](https://github.com/Steemhunt/docs#refresh-the-sdk-snapshot). The snapshot includes hidden Vocs search files. Publishing the npm package does not update the website.
