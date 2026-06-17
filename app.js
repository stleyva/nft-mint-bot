import { ethers } from "https://esm.sh/ethers@6.13.4";

const PRESETS_KEY = "mint_console_presets";

const EXPLORERS = {
  1: "https://etherscan.io",
  8453: "https://basescan.org",
  137: "https://polygonscan.com",
  42161: "https://arbiscan.io",
  10: "https://optimistic.etherscan.io",
  11155111: "https://sepolia.etherscan.io",
};

const CHAIN_NAMES = {
  1: "Ethereum",
  8453: "Base",
  137: "Polygon",
  42161: "Arbitrum",
  10: "Optimism",
  11155111: "Sepolia (testnet)",
};

// The handful of mint-function shapes that cover most NFT drops.
const MINT_PATTERNS = [
  { key: "mint_qty", label: "Mint a quantity I choose (most common)", sig: "function mint(uint256 quantity) external payable" },
  { key: "publicMint_qty", label: '"Public mint" with a quantity', sig: "function publicMint(uint256 quantity) external payable" },
  { key: "claim_qty", label: '"Claim" with a quantity (Manifold / thirdweb style drops)', sig: "function claim(uint256 quantity) external payable" },
  { key: "mintTo_qty", label: "Mint a quantity to a wallet address", sig: "function mintTo(address to, uint256 quantity) external payable" },
  { key: "mint_none", label: "Mint exactly 1, no quantity needed", sig: "function mint() external payable" },
  { key: "custom", label: "Other — I have the exact function text", sig: null },
];

const QUANTITY_NAMES = ["quantity", "amount", "qty", "numbertomint", "numberoftokens", "count", "_quantity", "_amount"];
const RECIPIENT_NAMES = ["to", "recipient", "receiver", "_to"];

const els = {
  connectWalletBtn: document.getElementById("connectWalletBtn"),
  walletInfo: document.getElementById("walletInfo"),
  walletAddr: document.getElementById("walletAddr"),
  walletChain: document.getElementById("walletChain"),
  walletBalance: document.getElementById("walletBalance"),

  presetSelect: document.getElementById("presetSelect"),
  loadPresetBtn: document.getElementById("loadPresetBtn"),
  deletePresetBtn: document.getElementById("deletePresetBtn"),
  savePresetBtn: document.getElementById("savePresetBtn"),

  labelInput: document.getElementById("labelInput"),
  contractInput: document.getElementById("contractInput"),
  mintPatternSelect: document.getElementById("mintPatternSelect"),
  detectBtn: document.getElementById("detectBtn"),
  detectStatus: document.getElementById("detectStatus"),
  customAbiField: document.getElementById("customAbiField"),
  customAbiInput: document.getElementById("customAbiInput"),
  extraArgsContainer: document.getElementById("extraArgsContainer"),

  quantityField: document.getElementById("quantityField"),
  quantityInput: document.getElementById("quantityInput"),
  recipientField: document.getElementById("recipientField"),
  recipientInput: document.getElementById("recipientInput"),
  priceFieldLabel: document.getElementById("priceFieldLabel"),
  priceInput: document.getElementById("priceInput"),
  totalLine: document.getElementById("totalLine"),

  repeatInput: document.getElementById("repeatInput"),
  priorityFeeInput: document.getElementById("priorityFeeInput"),
  maxFeeInput: document.getElementById("maxFeeInput"),
  gasLimitInput: document.getElementById("gasLimitInput"),

  reviewText: document.getElementById("reviewText"),
  armToggle: document.getElementById("armToggle"),
  armLabel: document.getElementById("armLabel"),
  fireBtn: document.getElementById("fireBtn"),
  statusLine: document.getElementById("statusLine"),

  logList: document.getElementById("logList"),
};

let provider = null;
let signer = null;
let userAddress = null;
let chainId = null;
let ethUsdPrice = null;
let currentFragment = null;
let currentInputsMeta = { quantityIndex: -1, recipientIndex: -1, extras: [] };

init();

function init() {
  MINT_PATTERNS.forEach((p) => {
    const opt = document.createElement("option");
    opt.value = p.key;
    opt.textContent = p.label;
    els.mintPatternSelect.appendChild(opt);
  });

  els.connectWalletBtn.addEventListener("click", connectWallet);
  els.mintPatternSelect.addEventListener("change", onPatternChange);
  els.customAbiInput.addEventListener("input", rebuildFragmentAndFields);
  els.detectBtn.addEventListener("click", runDetect);
  els.contractInput.addEventListener("input", () => {
    setDetectStatus("", false);
    updateTotalsAndReview();
  });
  [els.quantityInput, els.priceInput, els.repeatInput, els.recipientInput].forEach((el) =>
    el.addEventListener("input", updateTotalsAndReview)
  );
  els.armToggle.addEventListener("change", onArmToggle);
  els.fireBtn.addEventListener("click", onFire);
  els.savePresetBtn.addEventListener("click", savePreset);
  els.loadPresetBtn.addEventListener("click", loadSelectedPreset);
  els.deletePresetBtn.addEventListener("click", deleteSelectedPreset);

  refreshPresetOptions();
  onPatternChange();
  fetchEthUsdPrice();

  if (window.ethereum) {
    window.ethereum.on?.("accountsChanged", () => connectWallet());
    window.ethereum.on?.("chainChanged", () => connectWallet());
  }
}

/* ===== Wallet ===== */

async function connectWallet() {
  if (!window.ethereum) {
    setStatus("No wallet found in this browser — install MetaMask or Coinbase Wallet first.", "error");
    return;
  }
  try {
    provider = new ethers.BrowserProvider(window.ethereum);
    await provider.send("eth_requestAccounts", []);
    signer = await provider.getSigner();
    userAddress = await signer.getAddress();
    const network = await provider.getNetwork();
    chainId = Number(network.chainId);
    const balanceWei = await provider.getBalance(userAddress);

    els.walletInfo.classList.remove("hidden");
    els.walletAddr.textContent = shortAddr(userAddress);
    els.walletChain.textContent = CHAIN_NAMES[chainId] || `Chain ${chainId}`;
    els.walletBalance.textContent = `${parseFloat(ethers.formatEther(balanceWei)).toFixed(4)} ETH`;
    els.connectWalletBtn.textContent = "Reconnect";

    if (currentInputsMeta.recipientIndex !== -1 && !els.recipientInput.value) {
      els.recipientInput.value = userAddress;
    }

    updateTotalsAndReview();
  } catch (err) {
    console.error(err);
    setStatus(`Wallet connection failed: ${err.message || err}`, "error");
  }
}

async function fetchEthUsdPrice() {
  try {
    const res = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd");
    const data = await res.json();
    ethUsdPrice = data?.ethereum?.usd || null;
    updateTotalsAndReview();
  } catch (_) {
    ethUsdPrice = null; // USD estimate is a nice-to-have, not required
  }
}

/* ===== Mint pattern / dynamic fields ===== */

function getSelectedPatternKey() {
  return els.mintPatternSelect.value;
}

function getPatternSig(key) {
  const p = MINT_PATTERNS.find((p) => p.key === key);
  return p ? p.sig : null;
}

function getActiveSignature() {
  const key = getSelectedPatternKey();
  if (key === "custom") return els.customAbiInput.value.trim();
  return getPatternSig(key);
}

function onPatternChange() {
  els.customAbiField.classList.toggle("hidden", getSelectedPatternKey() !== "custom");
  rebuildFragmentAndFields();
}

function rebuildFragmentAndFields() {
  const sig = getActiveSignature();
  currentFragment = null;
  currentInputsMeta = { quantityIndex: -1, recipientIndex: -1, extras: [] };
  els.extraArgsContainer.innerHTML = "";

  if (sig) {
    try {
      const iface = new ethers.Interface([sig]);
      const fn = iface.fragments.find((f) => f.type === "function");
      if (fn) {
        currentFragment = fn;
        fn.inputs.forEach((input, idx) => {
          const nameLower = (input.name || "").toLowerCase();
          if (input.type.startsWith("uint") && QUANTITY_NAMES.includes(nameLower)) {
            currentInputsMeta.quantityIndex = idx;
          } else if (input.type === "address" && RECIPIENT_NAMES.includes(nameLower)) {
            currentInputsMeta.recipientIndex = idx;
          } else {
            currentInputsMeta.extras.push({ index: idx, name: input.name || `arg${idx}`, type: input.type });
          }
        });
      }
    } catch (_) {
      currentFragment = null;
    }
  }

  els.quantityField.classList.toggle("hidden", currentInputsMeta.quantityIndex === -1);
  els.recipientField.classList.toggle("hidden", currentInputsMeta.recipientIndex === -1);
  els.priceFieldLabel.textContent =
    currentInputsMeta.quantityIndex === -1 ? "Price for this mint (ETH)" : "Price per NFT (ETH)";

  if (currentInputsMeta.recipientIndex !== -1 && !els.recipientInput.value && userAddress) {
    els.recipientInput.value = userAddress;
  }

  currentInputsMeta.extras.forEach((extra) => {
    const wrapper = document.createElement("div");
    wrapper.className = "arg-field";
    const label = document.createElement("span");
    label.className = "field-label";
    label.textContent = `${extra.name} (${extra.type})`;
    const field = document.createElement("input");
    field.type = "text";
    field.className = "mono";
    field.dataset.extraIndex = String(extra.index);
    field.id = `extra-${extra.index}`;
    field.addEventListener("input", updateTotalsAndReview);
    wrapper.appendChild(label);
    wrapper.appendChild(field);
    els.extraArgsContainer.appendChild(wrapper);
  });

  updateTotalsAndReview();
}

/* ===== Auto-detect via on-chain bytecode ===== */

async function runDetect() {
  const addr = els.contractInput.value.trim();
  if (!ethers.isAddress(addr)) {
    setDetectStatus("Enter a valid contract address first.", true);
    return;
  }
  if (!provider) {
    setDetectStatus("Connect your wallet first so we can read the contract.", true);
    return;
  }
  setDetectStatus("Checking the contract…", false);
  try {
    const code = await provider.getCode(addr);
    if (!code || code === "0x") {
      setDetectStatus("No contract found at that address on this network.", true);
      return;
    }
    const codeLower = code.toLowerCase();
    const matches = [];
    MINT_PATTERNS.forEach((p) => {
      if (!p.sig) return;
      try {
        const iface = new ethers.Interface([p.sig]);
        const fn = iface.fragments.find((f) => f.type === "function");
        const selector = fn.selector.slice(2).toLowerCase();
        if (codeLower.includes(selector)) matches.push(p.key);
      } catch (_) { /* skip malformed candidate */ }
    });

    Array.from(els.mintPatternSelect.options).forEach((opt) => {
      const p = MINT_PATTERNS.find((p) => p.key === opt.value);
      if (!p) return;
      opt.textContent = matches.includes(p.key) ? `✓ ${p.label}` : p.label;
    });

    if (matches.length === 0) {
      setDetectStatus('No standard pattern matched. Pick "Other" and paste the exact function, or check the contract on Etherscan.', true);
    } else {
      els.mintPatternSelect.value = matches[0];
      onPatternChange();
      setDetectStatus(
        matches.length === 1
          ? `Found a likely match: "${MINT_PATTERNS.find((p) => p.key === matches[0]).label}".`
          : `Found ${matches.length} possible matches (✓ in the list) — pick the one that fits.`,
        false
      );
    }
  } catch (err) {
    console.error(err);
    setDetectStatus("Could not check the contract — try again in a moment.", true);
  }
}

function setDetectStatus(text, isError) {
  els.detectStatus.textContent = text;
  els.detectStatus.className = `detect-status ${isError ? "error" : ""}`;
}

/* ===== Totals & review ===== */

function computeTotalsWei() {
  const priceStr = els.priceInput.value.trim() || "0";
  let priceWei;
  try {
    priceWei = ethers.parseEther(priceStr);
  } catch (_) {
    priceWei = 0n;
  }
  const qty = currentInputsMeta.quantityIndex !== -1 ? Math.max(1, parseInt(els.quantityInput.value, 10) || 1) : 1;
  const repeat = Math.max(1, parseInt(els.repeatInput.value, 10) || 1);
  const perCallValueWei = currentInputsMeta.quantityIndex !== -1 ? priceWei * BigInt(qty) : priceWei;
  const grandTotalWei = perCallValueWei * BigInt(repeat);
  return { priceWei, qty, repeat, perCallValueWei, grandTotalWei };
}

function updateTotalsAndReview() {
  const { qty, repeat, grandTotalWei } = computeTotalsWei();
  const grandTotalEth = parseFloat(ethers.formatEther(grandTotalWei));
  const usd = ethUsdPrice ? grandTotalEth * ethUsdPrice : null;

  els.totalLine.textContent = `Total to send: ${grandTotalEth.toFixed(4)} ETH${
    usd ? ` (~$${usd.toLocaleString(undefined, { maximumFractionDigits: 2 })})` : ""
  }`;

  const addr = els.contractInput.value.trim();
  const validAddr = ethers.isAddress(addr);
  const fnName = currentFragment ? currentFragment.name : null;

  if (validAddr && fnName) {
    let line = `You're about to call "${fnName}"`;
    if (currentInputsMeta.quantityIndex !== -1) line += ` to mint ${qty} NFT${qty > 1 ? "s" : ""}`;
    line += ` on ${shortAddr(addr)}`;
    if (repeat > 1) line += `, sent as ${repeat} separate transactions`;
    line += `, sending a total of ${grandTotalEth.toFixed(4)} ETH`;
    if (usd) line += ` (~$${usd.toLocaleString(undefined, { maximumFractionDigits: 2 })})`;
    line += chainId ? ` on ${CHAIN_NAMES[chainId] || `chain ${chainId}`}.` : ".";
    els.reviewText.textContent = line;
  } else {
    els.reviewText.textContent = "Fill in the contract address above to see what you're about to send.";
  }

  updateFireEnabled();
}

/* ===== Presets ===== */

function getPresets() {
  try {
    return JSON.parse(localStorage.getItem(PRESETS_KEY)) || [];
  } catch {
    return [];
  }
}

function setPresets(presets) {
  localStorage.setItem(PRESETS_KEY, JSON.stringify(presets));
}

function refreshPresetOptions() {
  const presets = getPresets();
  els.presetSelect.innerHTML = '<option value="">— new drop —</option>';
  presets.forEach((p, idx) => {
    const opt = document.createElement("option");
    opt.value = String(idx);
    opt.textContent = p.label || p.contract;
    els.presetSelect.appendChild(opt);
  });
}

function savePreset() {
  const contract = els.contractInput.value.trim();
  if (!contract) {
    setStatus("Add a contract address before saving a drop.", "error");
    return;
  }
  const preset = {
    label: els.labelInput.value.trim() || contract,
    contract,
    patternKey: getSelectedPatternKey(),
    customAbi: els.customAbiInput.value.trim(),
    price: els.priceInput.value.trim(),
    quantity: els.quantityInput.value.trim(),
    recipient: els.recipientInput.value.trim(),
    repeat: els.repeatInput.value.trim(),
    priorityFee: els.priorityFeeInput.value.trim(),
    maxFee: els.maxFeeInput.value.trim(),
    gasLimit: els.gasLimitInput.value.trim(),
  };
  const presets = getPresets();
  presets.push(preset);
  setPresets(presets);
  refreshPresetOptions();
  els.presetSelect.value = String(presets.length - 1);
  setStatus(`Saved "${preset.label}".`, "success");
}

function loadSelectedPreset() {
  const idx = els.presetSelect.value;
  if (idx === "") return;
  const preset = getPresets()[Number(idx)];
  if (!preset) return;

  els.labelInput.value = preset.label || "";
  els.contractInput.value = preset.contract || "";
  els.mintPatternSelect.value = preset.patternKey || "mint_qty";
  els.customAbiInput.value = preset.customAbi || "";
  onPatternChange();

  els.priceInput.value = preset.price || "";
  els.quantityInput.value = preset.quantity || "1";
  els.recipientInput.value = preset.recipient || "";
  els.repeatInput.value = preset.repeat || "1";
  els.priorityFeeInput.value = preset.priorityFee || "";
  els.maxFeeInput.value = preset.maxFee || "";
  els.gasLimitInput.value = preset.gasLimit || "";

  updateTotalsAndReview();
  setStatus(`Loaded "${preset.label}".`, "success");
}

function deleteSelectedPreset() {
  const idx = els.presetSelect.value;
  if (idx === "") return;
  const presets = getPresets();
  presets.splice(Number(idx), 1);
  setPresets(presets);
  refreshPresetOptions();
  setStatus("Drop deleted.", "success");
}

/* ===== Arm / Fire ===== */

function onArmToggle() {
  els.armLabel.textContent = els.armToggle.checked ? "Ready — go ahead" : "Not ready";
  updateFireEnabled();
}

function updateFireEnabled() {
  const ready = Boolean(
    signer && currentFragment && ethers.isAddress(els.contractInput.value.trim()) && els.armToggle.checked
  );
  els.fireBtn.disabled = !ready;
}

function buildArgs() {
  if (!currentFragment) return [];
  return currentFragment.inputs.map((input, idx) => {
    if (idx === currentInputsMeta.quantityIndex) {
      return BigInt(Math.max(1, parseInt(els.quantityInput.value, 10) || 1));
    }
    if (idx === currentInputsMeta.recipientIndex) {
      return els.recipientInput.value.trim();
    }
    const field = document.getElementById(`extra-${idx}`);
    return parseArgValue(input.type, field ? field.value.trim() : "");
  });
}

function parseArgValue(type, raw) {
  if (type.endsWith("[]")) {
    const baseType = type.slice(0, -2);
    return raw
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean)
      .map((v) => parseArgValue(baseType, v));
  }
  if (type.startsWith("uint") || type.startsWith("int")) {
    return BigInt(raw === "" ? "0" : raw);
  }
  return raw;
}

async function onFire() {
  els.fireBtn.disabled = true;
  setStatus("Preparing your transaction…", "");

  try {
    const contractAddr = els.contractInput.value.trim();
    if (!ethers.isAddress(contractAddr)) throw new Error("That doesn't look like a valid contract address");
    if (!currentFragment) throw new Error("We couldn't work out a mint function to call — check the setup above");

    const args = buildArgs();
    const { perCallValueWei, repeat } = computeTotalsWei();

    const overrides = { value: perCallValueWei };
    if (els.priorityFeeInput.value.trim()) {
      overrides.maxPriorityFeePerGas = ethers.parseUnits(els.priorityFeeInput.value.trim(), "gwei");
    }
    if (els.maxFeeInput.value.trim()) {
      overrides.maxFeePerGas = ethers.parseUnits(els.maxFeeInput.value.trim(), "gwei");
    }
    if (els.gasLimitInput.value.trim()) {
      overrides.gasLimit = BigInt(els.gasLimitInput.value.trim());
    }

    const contract = new ethers.Contract(contractAddr, [currentFragment], signer);
    const fnName = currentFragment.name;

    // Grab the starting nonce once so every call in `repeat` can go out
    // back-to-back without waiting on the previous one to confirm.
    const startNonce = await provider.getTransactionCount(userAddress, "pending");

    for (let i = 0; i < repeat; i++) {
      const entry = createLogEntry(`Mint #${i + 1} of ${repeat}`);
      try {
        const tx = await contract[fnName](...args, { ...overrides, nonce: startNonce + i });
        updateLogEntry(entry, "pending", tx.hash);
        tx.wait()
          .then((receipt) => updateLogEntry(entry, receipt?.status === 1 ? "confirmed" : "failed", tx.hash))
          .catch(() => updateLogEntry(entry, "failed", tx.hash));
      } catch (err) {
        console.error(err);
        updateLogEntry(entry, "failed", null, err.shortMessage || err.message);
      }
    }

    setStatus(`Sent ${repeat} transaction${repeat > 1 ? "s" : ""} — watch the log below.`, "success");
  } catch (err) {
    console.error(err);
    setStatus(`Couldn't mint: ${err.shortMessage || err.message || err}`, "error");
  } finally {
    els.armToggle.checked = false;
    onArmToggle();
  }
}

/* ===== Log panel ===== */

function createLogEntry(label) {
  const empty = els.logList.querySelector(".log-empty");
  if (empty) empty.remove();

  const row = document.createElement("div");
  row.className = "log-entry";
  row.innerHTML = `
    <span class="log-status pending">●</span>
    <span class="log-label">${label}</span>
    <span class="log-link"></span>
  `;
  els.logList.prepend(row);
  return row;
}

function updateLogEntry(row, status, txHash, errMsg) {
  const statusEl = row.querySelector(".log-status");
  const linkEl = row.querySelector(".log-link");
  statusEl.className = `log-status ${status}`;
  statusEl.textContent = status === "pending" ? "●" : status === "confirmed" ? "✓" : "✕";

  if (txHash) {
    const base = EXPLORERS[chainId];
    linkEl.innerHTML = base
      ? `<a href="${base}/tx/${txHash}" target="_blank" rel="noopener">${shortHash(txHash)}</a>`
      : shortHash(txHash);
  } else if (errMsg) {
    linkEl.textContent = errMsg.slice(0, 60);
  }
}

/* ===== Helpers ===== */

function setStatus(text, kind) {
  els.statusLine.textContent = text;
  els.statusLine.className = `status-line ${kind || ""}`;
}

function shortAddr(addr) {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

function shortHash(hash) {
  return `${hash.slice(0, 8)}…${hash.slice(-6)}`;
}
