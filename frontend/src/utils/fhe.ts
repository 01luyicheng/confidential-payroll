import { BrowserProvider, JsonRpcSigner, type Eip1193Provider, HDNodeWallet, keccak256, hexlify, getBytes, toBeHex, zeroPadValue, getAddress } from "ethers";
import { createInstance } from "fhevmjs";
import type { FhevmInstance } from "fhevmjs";

const NETWORK_CONFIG: Record<number, { kmsContractAddress: string; aclContractAddress: string; inputVerifierAddress?: string; gatewayUrl?: string }> = {
  31337: {
    kmsContractAddress: "0xbE0E383937d564D7FF0BC3b46c51f0bF8d5C311A",
    aclContractAddress: "0x50157CFfD6bBFA2DECe204a89ec419c23ef5755D",
    inputVerifierAddress: "0x69eE4C4D3C2A4aC0C69cbEB4E54D9E4D8d6e8A6B",
  },
  11155111: {
    kmsContractAddress: "0xbE0E383937d564D7FF0BC3b46c51f0bF8d5C311A",
    aclContractAddress: "0xf0Ffdc93b7E186bC2f8CB3dAA75D86d1930A433D",
    gatewayUrl: "https://gateway.sepolia.zama.ai",
  },
  1: {
    kmsContractAddress: "0x77627828a55156b04Ac0DC0eb30467f1a552BB03",
    aclContractAddress: "0xcA2E8f1F656CD25C01F05d0b243Ab1ecd4a8ffb6",
    gatewayUrl: "https://gateway.zama.ai",
  },
};

// FHEVM type enums (from @fhevm/mock-utils)
const FhevmType = {
  ebool: 0,
  euint4: 1,
  euint8: 2,
  euint16: 3,
  euint32: 4,
  euint64: 5,
  euint128: 6,
  eaddress: 7,
  euint256: 8,
} as const;

const FheType = {
  Bool: 0,
  Uint4: 1,
  Uint8: 2,
  Uint16: 3,
  Uint32: 4,
  Uint64: 5,
  Uint128: 6,
  Uint160: 7,
  Uint256: 8,
} as const;

// FHE type byte lengths
const FHE_TYPE_BYTES: Record<number, number> = {
  [FheType.Bool]: 1,
  [FheType.Uint8]: 1,
  [FheType.Uint16]: 2,
  [FheType.Uint32]: 4,
  [FheType.Uint64]: 8,
  [FheType.Uint128]: 16,
  [FheType.Uint160]: 20,
  [FheType.Uint256]: 32,
};

const FHEVM_HANDLE_VERSION = 0;
const HANDLE_HASH_DOMAIN_SEPARATOR = "ZK-w_hdl";
const RAW_CT_HASH_DOMAIN_SEPARATOR = "ZK-w_rct";

// Test mnemonic for coprocessor signers (from @fhevm/mock-utils constants)
const TEST_MNEMONIC = "test test test test test test test future home encrypt virtual machine";
const COPROCESSOR_SIGNERS_PATH = "m/44'/60'/2'/0";

// EIP712 types for InputVerification
const INPUT_VERIFICATION_EIP712_TYPES = {
  CiphertextVerification: [
    { name: "ctHandles", type: "bytes32[]" },
    { name: "userAddress", type: "address" },
    { name: "contractAddress", type: "address" },
    { name: "contractChainId", type: "uint256" },
    { name: "extraData", type: "bytes" },
  ],
};

let fhevmInstance: FhevmInstance | null = null;
let currentChainId: number | null = null;

function uint8ArrayToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function numberToHexNoPrefix(num: number): string {
  return num.toString(16).padStart(2, "0");
}

function removePrefix(str: string, prefix: string): string {
  if (str.startsWith(prefix)) {
    return str.slice(prefix.length);
  }
  return str;
}

function uintToBytes(value: bigint | number, byteLength: number): Uint8Array {
  const hex = BigInt(value).toString(16).padStart(byteLength * 2, "0");
  const bytes = new Uint8Array(byteLength);
  for (let i = 0; i < byteLength; i++) {
    bytes[byteLength - 1 - i] = parseInt(hex.slice(hex.length - 2 - i * 2, hex.length - i * 2), 16);
  }
  return bytes;
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  const totalLength = arrays.reduce((sum, arr) => sum + arr.length, 0);
  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const arr of arrays) {
    result.set(arr as Uint8Array, offset);
    offset += arr.length;
  }
  return result;
}

function addressToBytes(address: string): Uint8Array {
  const clean = address.toLowerCase().replace("0x", "");
  const bytes = new Uint8Array(20);
  for (let i = 0; i < 20; i++) {
    bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

/**
 * Compute handle hash21 using keccak256
 * handle_hash = keccak256("ZK-w_hdl" || blobHash || index || aclAddress || chainId)
 */
function computeInputHash21(
  blobHashBytes32: Uint8Array,
  aclAddress: string,
  chainId: number,
  index: number,
): string {
  const encoder = new TextEncoder();
  const domainSepBytes = encoder.encode(HANDLE_HASH_DOMAIN_SEPARATOR);
  const index1Byte = new Uint8Array([index]);
  const acl20Bytes = addressToBytes(aclAddress);
  const chainId32Bytes = uintToBytes(chainId, 32);
  return keccak256(concatBytes(domainSepBytes, blobHashBytes32, index1Byte, acl20Bytes, chainId32Bytes));
}

/**
 * Create an input handle
 */
function createInputHandle(
  blobHashBytes32: Uint8Array,
  aclAddress: string,
  chainId: number,
  fhevmType: number,
  version: number,
  index: number,
): Uint8Array {
  const hash21 = computeInputHash21(blobHashBytes32, aclAddress, chainId, index);
  const hashBytes = getBytes(hash21);

  const handleBytes32 = new Uint8Array(32);
  handleBytes32.set(hashBytes, 0);
  handleBytes32[21] = index;

  const chainId8Bytes = uintToBytes(chainId, 8);
  handleBytes32.set(chainId8Bytes, 22);
  handleBytes32[30] = fhevmType;
  handleBytes32[31] = version;

  return handleBytes32;
}

/**
 * Compute handles from ciphertext
 */
function computeHandles(
  ciphertextWithZKProof: Uint8Array,
  fhevmTypes: number[],
  aclContractAddress: string,
  chainId: number,
  version: number,
): Uint8Array[] {
  const encoder = new TextEncoder();
  const domainSepBytes = encoder.encode(RAW_CT_HASH_DOMAIN_SEPARATOR);
  const blobHashBytes32 = getBytes(keccak256(concatBytes(domainSepBytes, ciphertextWithZKProof)));

  return fhevmTypes.map((fhevmType, index) => {
    return createInputHandle(blobHashBytes32, aclContractAddress, chainId, fhevmType, version, index);
  });
}

/**
 * Compute mock ciphertext with ZK proof
 */
function computeMockCiphertextWithZKProof(
  clearTextValuesBigInt: bigint[],
  fheTypes: number[],
  rand32BufferList: Uint8Array[],
): Uint8Array {
  let encrypted: Uint8Array = new Uint8Array(0);
  for (let i = 0; i < clearTextValuesBigInt.length; i++) {
    const fheByteLen = FHE_TYPE_BYTES[fheTypes[i]] || 32;
    const fheType1Byte: Uint8Array = new Uint8Array([fheTypes[i]]);
    const clearTextValueBytes: Uint8Array = uintToBytes(clearTextValuesBigInt[i], fheByteLen);
    const rand32Buffer: Uint8Array = rand32BufferList[i];
    encrypted = concatBytes(encrypted, fheType1Byte, clearTextValueBytes, rand32Buffer);
  }
  return getBytes(keccak256(encrypted));
}

/**
 * Compute input proof hex from handles, signatures, and extra data.
 */
function computeInputProofHex(handlesBytes32Hex: string[], coprocessorsSignaturesHex: string[], extraData: string): string {
  const numHandles = handlesBytes32Hex.length;
  const numCoprocessorSigners = coprocessorsSignaturesHex.length;

  const numHandlesHexByte1 = numberToHexNoPrefix(numHandles);
  const numCoprocessorSignersHexByte1 = numberToHexNoPrefix(numCoprocessorSigners);

  let inputProofHex = "0x" + numHandlesHexByte1 + numCoprocessorSignersHexByte1;

  for (let i = 0; i < numHandles; i++) {
    const handlesBytes32HexNoPrefix = removePrefix(handlesBytes32Hex[i], "0x");
    inputProofHex += handlesBytes32HexNoPrefix;
  }

  for (const signatureHex of coprocessorsSignaturesHex) {
    const signatureBytes65HexNoPrefix = removePrefix(signatureHex, "0x");
    inputProofHex += signatureBytes65HexNoPrefix;
  }

  inputProofHex += removePrefix(extraData, "0x");

  return inputProofHex;
}

/**
 * Get coprocessor signer wallets from test mnemonic
 */
function getCoprocessorSigners(count: number = 1): HDNodeWallet[] {
  const wallets: HDNodeWallet[] = [];
  for (let i = 0; i < count; i++) {
    const wallet = HDNodeWallet.fromPhrase(TEST_MNEMONIC, undefined, COPROCESSOR_SIGNERS_PATH + "/" + i);
    wallets.push(wallet);
  }
  return wallets;
}

/**
 * Generate mock coprocessor signatures for handles
 */
async function generateMockCoprocessorSignatures(
  handlesBytes32Hex: string[],
  userAddress: string,
  contractAddress: string,
  contractChainId: number,
  extraData: string,
  signerCount: number = 1,
): Promise<string[]> {
  const signers = getCoprocessorSigners(signerCount);

  const domain = {
    name: "InputVerification",
    version: "1",
    chainId: BigInt(31337), // Gateway chain ID for local
    verifyingContract: "0x69eE4C4D3C2A4aC0C69cbEB4E54D9E4D8d6e8A6B",
  };

  const message = {
    ctHandles: handlesBytes32Hex.map((h) => zeroPadValue(toBeHex(BigInt(h)), 32)),
    userAddress: getAddress(userAddress),
    contractAddress: getAddress(contractAddress),
    contractChainId: BigInt(contractChainId),
    extraData: extraData,
  };

  const signatures: string[] = [];
  for (const signer of signers) {
    const signature = await signer.signTypedData(domain, INPUT_VERIFICATION_EIP712_TYPES, message);
    signatures.push(signature);
  }

  return signatures;
}

/**
 * Pure frontend mock encryption without any RPC calls.
 */
async function mockEncryptUint32(
  value: number,
  contractAddress: string,
  userAddress: string,
  chainId: number,
): Promise<{ handle: string; inputProof: string }> {
  const aclAddress = NETWORK_CONFIG[chainId]?.aclContractAddress;
  if (!aclAddress) {
    throw new Error(`No ACL address configured for chain ${chainId}`);
  }

  const clearTextValueBigInt = BigInt(value);
  const fhevmType = FhevmType.euint32;
  const fheType = FheType.Uint32;

  // Generate random 32-byte buffers
  const rand32Buffer = crypto.getRandomValues(new Uint8Array(32));

  // Compute mock ciphertext
  const mockCiphertext = computeMockCiphertextWithZKProof(
    [clearTextValueBigInt],
    [fheType],
    [rand32Buffer],
  );

  // Compute handles
  const handles = computeHandles(
    mockCiphertext,
    [fhevmType],
    aclAddress,
    chainId,
    FHEVM_HANDLE_VERSION,
  );

  const handlesHex = handles.map((h) => hexlify(h));

  // Generate mock signatures
  const extraData = "0x00";
  const signatures = await generateMockCoprocessorSignatures(
    handlesHex,
    userAddress,
    contractAddress,
    chainId,
    extraData,
    1,
  );

  // Build input proof
  const inputProof = computeInputProofHex(handlesHex, signatures, extraData);

  return {
    handle: handlesHex[0],
    inputProof,
  };
}

export async function getFhevmInstance(
  provider: BrowserProvider,
  eip1193Provider: Eip1193Provider,
): Promise<FhevmInstance> {
  const network = await provider.getNetwork();
  const chainId = Number(network.chainId);

  if (fhevmInstance && currentChainId === chainId) {
    return fhevmInstance;
  }

  const config = NETWORK_CONFIG[chainId];
  if (!config) {
    throw new Error(`Unsupported chain ID: ${chainId}. Supported: 31337 (local), 11155111 (Sepolia), 1 (mainnet)`);
  }

  if (chainId === 31337) {
    throw new Error("Local mock network does not support real FHE encryption. Use mockEncryptUint32 instead.");
  }

  fhevmInstance = await createInstance({
    kmsContractAddress: config.kmsContractAddress,
    aclContractAddress: config.aclContractAddress,
    gatewayUrl: config.gatewayUrl,
    network: eip1193Provider,
  });
  currentChainId = chainId;

  return fhevmInstance;
}

export async function encryptUint32(
  value: number,
  contractAddress: string,
  signer: JsonRpcSigner,
  provider: BrowserProvider,
  _eip1193Provider: Eip1193Provider,
): Promise<{ handle: string; inputProof: string }> {
  const network = await provider.getNetwork();
  const chainId = Number(network.chainId);

  if (chainId === 31337) {
    const userAddress = await signer.getAddress();
    return mockEncryptUint32(value, contractAddress, userAddress, chainId);
  }

  const instance = await getFhevmInstance(provider, _eip1193Provider);
  const userAddress = await signer.getAddress();

  const encrypted = await instance
    .createEncryptedInput(contractAddress, userAddress)
    .add32(value)
    .encrypt();

  return {
    handle: `0x${uint8ArrayToHex(encrypted.handles[0])}`,
    inputProof: `0x${uint8ArrayToHex(encrypted.inputProof)}`,
  };
}

export async function decryptUint32(
  handle: string,
  contractAddress: string,
  signer: JsonRpcSigner,
  provider: BrowserProvider,
  _eip1193Provider: Eip1193Provider,
): Promise<number> {
  const network = await provider.getNetwork();
  const chainId = Number(network.chainId);

  if (chainId === 31337) {
    // For mock decryption, we can't easily get the clear text back
    // without the mock database. Return a placeholder or try to call the contract.
    // For local demo, we'll just return 0 as a placeholder.
    console.warn("Mock decryption not fully implemented for local network");
    return 0;
  }

  const instance = await getFhevmInstance(provider, _eip1193Provider);
  const userAddress = await signer.getAddress();
  const keypair = instance.generateKeypair();
  const eip712 = instance.createEIP712(keypair.publicKey, contractAddress);
  const signature = await signer.signTypedData(
    eip712.domain,
    eip712.types,
    eip712.message,
  );
  const decrypted = await instance.reencrypt(
    BigInt(handle),
    keypair.privateKey,
    keypair.publicKey,
    signature,
    contractAddress,
    userAddress,
  );
  return Number(decrypted);
}
