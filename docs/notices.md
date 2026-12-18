# Third-party notices

Keyshift's own source is distributed under the [MIT license](../LICENSE). The following dependencies are installed by npm and retain their own licenses. See [the lockfile](../package-lock.json) for exact versions, integrity hashes and transitive dependencies.

| Dependency | Use | License |
| --- | --- | --- |
| React and React DOM | Browser interface | [MIT](licenses/react.txt) and [MIT](licenses/react-dom.txt) |
| Radix Select | Accessible menus | [MIT](licenses/react-select.txt) |
| Stellar JavaScript SDK | Account data, transaction envelopes and signature verification | [Apache-2.0](licenses/stellar-sdk.txt) |
| Freighter API | Optional wallet message check-in | [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) |
| Inter, via Fontsource | Interface and film typography | [SIL Open Font License 1.1](licenses/inter.txt) |
| Lucide React | Interface icons | [ISC and included icon notices](licenses/lucide-react.txt) |

The [Python checks](../proof/requirements.txt) install their own dependencies. The browser uses public [Stellar Testnet Horizon](https://horizon-testnet.stellar.org/) data for optional live comparisons. The project is independent of Stellar Development Foundation.

The short film uses Keyshift's simulated devices, original motion graphics and music, and synthesized English narration using [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) through [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx). The voice model and weights are separate from this repository. The people shown in the rehearsal are fictional.

## README artwork

The header uses the [Keyshift mark](../public/key.svg). The technology labels use the Stellar, React, TypeScript, Vite, Python and Vitest glyphs from [Simple Icons 16.41.0](https://github.com/simple-icons/simple-icons/tree/16.41.0). Simple Icons publishes its collection under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). Individual marks remain subject to their owners’ rights and [brand guidelines](https://github.com/simple-icons/simple-icons/blob/develop/DISCLAIMER.md). The labels identify technologies in use. No endorsement is implied.
