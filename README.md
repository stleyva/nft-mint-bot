# Mint Console

A point-and-click tool for minting NFTs from any contract. No coding required — paste in a contract address, tell it what kind of mint button the project uses (or let it check automatically), review exactly what you're about to spend, then mint.

## How it works, in plain terms

1. **Connect your wallet** (MetaMask, Coinbase Wallet, or anything similar) using the button at the top.
2. **Paste the contract address** for the drop. You'll find this on the project's own site, or on its OpenSea page under "Details."
3. **Pick what kind of mint button it has**, or click "Check the contract for me" — this reads the contract directly off the blockchain and tells you which of the common patterns it matches, no guessing required.
4. **Set how many to mint and the price per NFT.** The total you're about to send updates live.
5. **Review the plain-English summary**, flip the switch to "Ready," and click **Mint now**.

## What "Check the contract for me" actually does

It downloads the contract's compiled code from the blockchain (free, read-only, costs nothing) and looks for the telltale 4-byte fingerprint of each common mint function. If it finds a match, it ticks that option in the dropdown for you. If nothing matches, the project probably uses a less common function name — in that case, pick **"Other"** and paste the exact function text (ask the project's Discord/support, or look it up on Etherscan's "Contract" tab under "Write Contract").

## Saved drops

Once you've set up a drop, click **Save this drop** to keep it for later — useful for projects with multiple mint phases, or ones you want to come back to. Saved drops live only in your own browser.

## Safety notes (read this before your first real mint)

- This page never asks for your seed phrase or private key. It only ever requests a signature through your wallet's own popup — exactly like any other site you connect a wallet to.
- **Always double-check the contract address** against the project's official site, X/Twitter, or Discord before minting. Scammers sometimes spread fake contract addresses. This tool has no way to know if an address is the real one — that check is still on you.
- The "Send multiple times in a row" option (under "More options") sends that many *real* transactions, each spending real gas. Leave it at 1 unless you specifically need more than one transaction.
- Start small. Test with a small, cheap, or free mint before trusting it with something expensive.

## Doing a completely free test run first

Before using this on a real, paid mint, it's worth running through the whole flow with zero money at risk:

1. In your wallet, switch networks to **Sepolia** (a test network — the ETH there is fake and worthless, which is exactly what you want for testing).
2. Get free Sepolia test ETH from a faucet — search "Sepolia faucet" and use any reputable one (e.g. Google's, Alchemy's, or QuickNode's).
3. Deploy your own free test NFT collection with a no-code tool like [nfts2me.com](https://nfts2me.com) (a few clicks, no coding, free on testnets) — this gives you a contract address you know is safe, plus the exact function name shown right there in their dashboard or on its Etherscan page.
4. Paste that address into Mint Console, run "Check the contract for me," set quantity to 1 and price to 0, arm, and mint.
5. Watch it show up in the transaction log with a link to Sepolia Etherscan — confirming the whole flow works end to end.

Once that works, you're ready to point it at a real drop.

## Running locally

```bash
npx serve .
# or
python3 -m http.server 8080
```

## Putting it online with GitHub Pages (no coding, just clicking)

1. Go to [github.com](https://github.com) and log in.
2. Click the **+** in the top right → **New repository**. Name it `nft-mint-bot`, set it to **Public**, then click **Create repository**.
3. On the new (empty) repo page, click **uploading an existing file**.
4. Drag in `index.html`, `style.css`, `app.js`, and `README.md`, then click **Commit changes**.
5. Go to the repo's **Settings** tab → **Pages** (in the left sidebar) → under "Build and deployment," set Source to **Deploy from a branch**, branch **main**, folder **/ (root)** → **Save**.
6. Wait a minute or two, then visit `https://<your-username>.github.io/nft-mint-bot/` — that's your live mint console.

## Files

- `index.html` — the guided, step-by-step layout
- `style.css` — the fire-control console visual system
- `app.js` — wallet connection, contract detection, dynamic fields, presets, sending transactions
