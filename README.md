# Hex Sticker Holder

Hex Sticker Holder creates printable STL files for hex sticker holders in your browser. It is deployed at [jamesblair.me/tools/sticker-holder](https://jamesblair.me/tools/sticker-holder/).

## Start

The app needs Node.js 22.13 or later.

```sh
npm ci
npm run dev
```

Open the local address that the development server shows.

## Commands

```sh
npm run lint
npm run test:model
npm run build
```

## Lid artwork

You can choose an SVG from the logo browser or upload your own SVG.

- Catalog logos remove their badge background. The app simplifies dense artwork for a reliable 0.2 mm print modifier.
- Uploaded SVG files keep every filled contour. The app converts the artwork to black.
- In the assembled preview, select the artwork to show its controls. Drag it to move it. Use a corner to scale it. Use the round handle to rotate it.
- Press Delete or Backspace to remove selected artwork.

The STL download includes the holder and an aligned 0.2 mm lid modifier when artwork is present.

## Theming

The tool ships with plain, neutral styling. Every color, the font and the corner radius come from `--tool-*` CSS variables defined in `app/globals.css`:

`--tool-font`, `--tool-bg`, `--tool-fg`, `--tool-muted`, `--tool-surface`, `--tool-card`, `--tool-line`, `--tool-accent`, `--tool-accent-fg`, `--tool-accent-line`, `--tool-focus`, `--tool-radius`, `--tool-stage`, `--tool-stage-fg`, `--tool-stage-line`, `--tool-stage-accent`, plus the optional `--tool-accent-hover`, `--tool-danger`, `--tool-field-line` (form field borders) and `--tool-focus-offset`.

The page links `/brand/brand.css` from the root of whatever origin serves it. To theme the tool on your own site, serve a stylesheet there that sets those variables on `:root`. The defaults sit in a cascade layer, so an unlayered brand sheet wins regardless of load order. With no brand sheet, the request 404s and the defaults stay. On jamesblair.me the tool picks up the site's brand this way.

## License

This project is licensed under the [MIT License](LICENSE).
