# Deployments and setup transactions

Everything is on **Hedera testnet (296)** and **Sepolia**. Each link below was checked on 2026-12-06 and succeeded.

## Hedera testnet

| What | Address / ID | Link |
|---|---|---|
| LatchVault | `0x1a609ee2da681c6be735d87a700d71d0e59b806e` | https://hashscan.io/testnet/contract/0x1a609ee2da681c6be735d87a700d71d0e59b806e |
| Settlement token (Circle testnet USDC, HTS) | `0.0.429274` | https://hashscan.io/testnet/token/0.0.429274 |
| Agent account | `0.0.8150387` (EVM `0x6D841F79E83E4274eF4B6db14E557E8aae244f5e`) | https://hashscan.io/testnet/account/0.0.8150387 |
| Decision log (HCS) | `0.0.11742235` | https://hashscan.io/testnet/topic/0.0.11742235 |
| Chainlink HBAR/USD | `0x59bC155EB6c6C415fE43255aF66EcF0523c92B4a` | https://hashscan.io/testnet/contract/0x59bC155EB6c6C415fE43255aF66EcF0523c92B4a |
| SaucerSwap V1 router | `0.0.19264` | https://hashscan.io/testnet/contract/0.0.19264 |

| Transaction | Link |
|---|---|
| Deploy LatchVault | https://hashscan.io/testnet/transaction/0x1bc4e76dcaedae9525c1b9a703b9cb4e96a81197130228d45435990da4d42679 |
| Vault associates USDC (HIP-719) | https://hashscan.io/testnet/transaction/0xf5a994dcc84277bba3cc62f34a3228d8fa31bee14ed373347ebb703d6246d33c |
| Fund treasury with 5 USDC | https://hashscan.io/testnet/transaction/0x49a760ce49bb77cad4e58666a4753d4879f779bbf0b7f077b9775f0e3ec05c2a |
| HBAR demo: buy | https://hashscan.io/testnet/transaction/0x5bb41b1df48958de8cb5c42ba12b53aacc9cb8f790e93723c72e98a20094d1e7 |
| HBAR demo: SaucerSwap hedge | https://hashscan.io/testnet/transaction/0x001fb7bd094c902edf668e05c1ffb13ec8e2a6f8ca7532345aa8388d0bd44a9e |
| HBAR demo: settle from Chainlink | https://hashscan.io/testnet/transaction/0x5d91ea1fc5661259415b3382d764456cd0495f3fc555691f9bee9ffb9a97a35d |
| HBAR demo: claim | https://hashscan.io/testnet/transaction/0x3088ea4f806d6fd2f5deb4006e658bb2e452f2813053b759802e7b397b5effbd |
| x402: lock bought after a paid quote | https://hashscan.io/testnet/transaction/0x2fae2d1f99fe02ed058d9cf4f877b0c720aa4ccb1d5cf0e2a99b1cef7e5371f6 |
| x402: fee earned, 0.01 USDC | https://hashscan.io/testnet/transaction/1796480660.997328104 |
| x402: market data bought, 0.003 USDC | https://hashscan.io/testnet/transaction/1796479732.664913837 |
| x402: inference bought, 0.003 USDC | https://hashscan.io/testnet/transaction/1796480695.857313104 |

## ENS on Sepolia (ENSv2)

Project name: **https://sepolia.app.ens.domains/latch.eth**

| Name | Purpose | Link |
|---|---|---|
| `latch.eth` | project root, owned by the team key | https://sepolia.app.ens.domains/latch.eth |
| `underwriter.latch.eth` | the agent: ENSIP-26 records, ENSIP-31 payment preference, ENSIP-28 accounts | https://sepolia.app.ens.domains/underwriter.latch.eth |
| `locks.latch.eth` | catalogue parent, delegated to the agent | https://sepolia.app.ens.domains/locks.latch.eth |
| `<slug>.locks.latch.eth` | one expiring subname per live lock, for example `usdsgd-30d-20270104.locks.latch.eth` | https://sepolia.app.ens.domains/usdsgd-30d-20270104.locks.latch.eth |

The full, current list of lock subnames is on the app's `/proof` page, read live from `locks.latch.eth`.

| Contract | Address |
|---|---|
| Root registry for `latch.eth` | `0xD30C283C13cDe97b2540cD02D27981c6501190b6` |
| Locks registry | `0x8F8303ffC01276EDD83F5F1Ee351A18256A6f004` |
| Team resolver | `0xe9a6Ac64989a2613b1A044306E669ad42b4b6E8a` |
| Catalogue resolver | `0x3d5eb7E5822bebAE6bbA583d017a3cA3a24382cf` |

| Setup transaction | Link |
|---|---|
| Deploy team resolver | https://sepolia.etherscan.io/tx/0xb03eb5eb0cc047f35c7ff361784b94d00743f1648613676ac358b93aa8f245c7 |
| Deploy catalogue resolver | https://sepolia.etherscan.io/tx/0x4f1973ac670ea92a8a12363ac7ad7f59e4d56e457fb3a23cc248016c23c78dbf |
| Deploy locks registry | https://sepolia.etherscan.io/tx/0x4785faa18d4f57bf30b3d55c6032d3b44b8750be4d09326304e3a94b358ef732 |
| Create `underwriter.latch.eth` | https://sepolia.etherscan.io/tx/0x4d252799f04123a7d7c7b17202b88a8711bf0df95e2ed4385820e70d9dd70076 |
| Create `locks.latch.eth` | https://sepolia.etherscan.io/tx/0x89599a21b2bfea334792eea3a8017f942554dae59c21ef61b820b69e4003899b |
| Agent gets registrar roles on the locks registry | https://sepolia.etherscan.io/tx/0x518d24dba9dc694451d39573d720b437aa9d7e8af7fa3d97e064f0a261786bc0 |
| Agent gets set-text role on the catalogue resolver | https://sepolia.etherscan.io/tx/0x955ae0751cd71eefa728224884019ad845ca7d3205ced06ad3d2c81b034245ca |
| ENSIP-26 / 28 / 31 records | https://sepolia.etherscan.io/tx/0x419a53e6ee3b01284d293689cd9245d5f860901d408bba7c0b160029ae8e9c2f |

The records still point at `localhost` until the app is deployed. Then run `npm run ens:agent` with `NEXT_PUBLIC_APP_URL` set to the live address.

## ERC-8004 identity and ENSIP-25 (2026-12-06)

| What | Value |
|---|---|
| Identity Registry (Hedera testnet) | `0x8004A818BFB912233c491871b3d84c89A494BD9e` |
| Agent id | **525**, owned by the agent account `0x6D841F79E83E4274eF4B6db14E557E8aae244f5e` |
| Register transaction | https://hashscan.io/testnet/transaction/0xc5701eacaa494b8cc80ad79945d5399a782c8f98ffd23ba482614ec4287b28d4 |
| agentURI | https://latch-price-lock.vercel.app/.well-known/agent-registration.json |
| ENSIP-25 record on `underwriter.latch.eth` | `agent-registration[0x00010000020128148004a818bfb912233c491871b3d84c89a494bd9e][525] = 1` |
| ENSIP-25 transaction (Sepolia) | https://sepolia.etherscan.io/tx/0xbdd1b77ac9353ba9f131df79a8c0b2da99f83c3133d09cafa0a0a9f63c285e9b |
