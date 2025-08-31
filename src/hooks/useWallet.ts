import { useState, useEffect, useCallback } from 'react';
import { createPublicClient, createWalletClient, custom, type PublicClient, type WalletClient } from 'viem';
import { sepolia } from 'viem/chains';

/**
 * Custom hook for managing wallet connection
 * @param onConnected - Optional callback triggered after successful connection
 * @returns Object containing wallet state and connection methods
 */
export const useWallet = (onConnected?: () => void) => {
  const [publicClient, setPublicClient] = useState<PublicClient | null>(null);
  const [walletClient, setWalletClient] = useState<WalletClient | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [_, setError] = useState<string | null>(null);

  const persistConnection = (address: string) => {
    localStorage.setItem('walletConnected', 'true');
    localStorage.setItem('walletAddress', address);
  };

  const connect = useCallback(async () => {
    if (!window.ethereum) {
      setError('MetaMask not detected. Please install MetaMask first.');
      return;
    }

    setIsLoading(true);
    setError(null);
    
    try {
      // Request account access if needed
      await window.ethereum.request({ method: 'eth_requestAccounts' });
      
      // Switch to Sepolia if needed
      try {
        await window.ethereum.request({
          method: 'wallet_switchEthereumChain',
          params: [{ chainId: '0xaa36a7' }] // Sepolia chainId
        });
      } catch (err) {
        const switchError = err as { code: number };
        // This error code indicates the chain is not added to MetaMask
        if (switchError.code === 4902) {
          setError('Please add Sepolia network to MetaMask');
          return;
        }
        throw switchError;
      }

      const walletClient = createWalletClient({
        chain: sepolia,
        transport: custom(window.ethereum)
      });
      const publicClient = createPublicClient({
        chain: sepolia,
        transport: custom(window.ethereum)
      });
      const [address] = await walletClient.requestAddresses();
      if (!address) {
        throw new Error('No accounts found');
      }
      
      persistConnection(address);
      
      setPublicClient(publicClient);
      setWalletClient(walletClient);
      setIsConnected(true);
      setWalletAddress(address);
      onConnected?.();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      setError(`Connection failed: ${message}`);
    } finally {
      setIsLoading(false);
    }
  }, [onConnected]);

  const disconnect = useCallback(() => {
    setPublicClient(null);
    setWalletClient(null);
    setIsConnected(false);
    setWalletAddress(null);
    localStorage.removeItem('walletConnected');
    localStorage.removeItem('walletAddress');
  }, []);

  useEffect(() => {
    const autoConnect = async () => {
      const wasConnected = localStorage.getItem('walletConnected');
      const savedAddress = localStorage.getItem('walletAddress');
      
      if (wasConnected && savedAddress && window.ethereum) {
        setIsLoading(true);
        try {
          const walletClient = createWalletClient({
            chain: sepolia,
            transport: custom(window.ethereum)
          });
          const publicClient = createPublicClient({
            chain: sepolia,
            transport: custom(window.ethereum)
          });
          const [address] = await walletClient.getAddresses();
          
          if (address === savedAddress) {
            setPublicClient(publicClient);
            setWalletClient(walletClient);
            setWalletAddress(address);
            setIsConnected(true);
            onConnected?.();
          } else {
            disconnect();
          }
        } catch (error) {
          console.error('Auto-connect failed:', error);
          disconnect();
        } finally {
          setIsLoading(false);
        }
      }
    };

    autoConnect();
  }, [disconnect, onConnected]);

  return {
    publicClient,
    walletClient,
    isConnected,
    walletAddress,
    isLoading,
    connect,
    disconnect
  };
};
