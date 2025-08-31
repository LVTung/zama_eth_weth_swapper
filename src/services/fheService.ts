import { encodeFunctionData, type PublicClient, type WalletClient } from 'viem';
import { type FhevmInstance } from "@zama-fhe/relayer-sdk/bundle";
import { WETH_ADDRESS, WETH_ABI } from '../contracts/WETH';

let output$ = Promise.resolve<number | bigint>(0);
export class FheService {
  static async readContract(
    publicClient: PublicClient,
    walletClient: WalletClient,
    instance: FhevmInstance,
    functionName: string
  ): Promise<number | bigint>  {
    output$ = output$.then(() => this._readContract(
      publicClient,
      walletClient,
      instance,
      functionName
    ));
    return output$;
  }
  static async _readContract(
    publicClient: PublicClient,
    walletClient: WalletClient,
    instance: FhevmInstance,
    functionName: string
  ): Promise<number | bigint> {
    try {

      const [address] = await walletClient.getAddresses();
      const userAddress = address || '';

      const data = encodeFunctionData({
        abi: WETH_ABI,
        functionName: functionName as any,
        args: [userAddress],
      });

      const { data: rawData } = await publicClient.call({
        data,
        to: WETH_ADDRESS,
        account: userAddress as `0x${string}`,
      });

      const sessionData = localStorage.getItem('fheSession');
      let result;
      
      if (sessionData) {
        const { signature, publicKey, privateKey, timestamp, duration, expiresAt } = JSON.parse(sessionData);
        
        if (Date.now() < expiresAt) {
          const handleContractPairs = [{
            handle: rawData as string,
            contractAddress: WETH_ADDRESS,
          }];

          result = await instance.userDecrypt(
            handleContractPairs,
            privateKey,
            publicKey,
            signature.replace("0x", ""),
            [WETH_ADDRESS],
            userAddress,
            timestamp,
            duration
          );
        }
      }

      if (!result) {
        const keypair = instance.generateKeypair();
        const handleContractPairs = [{
          handle: rawData as string,
          contractAddress: WETH_ADDRESS,
        }];
        const startTimeStamp = Math.floor(Date.now() / 1000).toString();
        const durationDays = "1";
        const contractAddresses = [WETH_ADDRESS];

        const eip712 = instance.createEIP712(keypair.publicKey, contractAddresses, startTimeStamp, durationDays);

        console.log('eip712.domain', eip712.domain);

        const signature = await walletClient.signTypedData({
          account: address as `0x${string}`,
          domain: {
            ...eip712.domain,
            verifyingContract: eip712.domain.verifyingContract as `0x${string}`
          },
          types: { UserDecryptRequestVerification: eip712.types.UserDecryptRequestVerification },
          primaryType: 'UserDecryptRequestVerification',
          message: eip712.message
        });

        const newSessionData = {
          signature: signature.replace("0x", ""),
          publicKey: keypair.publicKey,
          privateKey: keypair.privateKey,
          timestamp: startTimeStamp,
          duration: durationDays,
          expiresAt: Date.now() + 24 * 1 * 60 * 1000
        };
        localStorage.setItem('fheSession', JSON.stringify(newSessionData));

        result = await instance.userDecrypt(
          handleContractPairs,
          keypair.privateKey,
          keypair.publicKey,
          signature.replace("0x", ""),
          [WETH_ADDRESS],
          userAddress,
          startTimeStamp,
          durationDays
        );
      }

      const value = result[rawData as string];
      if (typeof value === 'number') {
        return value;
      } else if (typeof value === 'bigint') {
        return BigInt(value);
      } else if (typeof value === 'string') {
        const num = parseInt(value, 10);
        return isNaN(num) ? BigInt(0) : num;
      }
      return 0;
    } catch (error) {
      console.error('Error reading contract:', error);
      return 0;
    }
  }
}
