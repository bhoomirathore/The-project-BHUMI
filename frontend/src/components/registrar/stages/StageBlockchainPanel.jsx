import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink, Link2, Loader2, RefreshCw, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import TransactionStatusPill from '@/components/TransactionStatusPill';
import registrarService from '@/services/registrarService';

async function waitForReceipt(ethereum, txHash, timeoutMs = 120000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const receipt = await ethereum.request({
      method: 'eth_getTransactionReceipt',
      params: [txHash],
    });
    if (receipt) return receipt;
    await new Promise((r) => setTimeout(r, 2500));
  }
  throw new Error('Transaction confirmation timed out. Check MetaMask activity.');
}

export default function StageBlockchainPanel({
  application,
  syncing,
  onStartSync,
  onMetaMaskConfirm,
  onSimulateFailure,
}) {
  const [mmAccount, setMmAccount] = useState(null);
  const [mmBusy, setMmBusy] = useState(false);
  const [mmStep, setMmStep] = useState('');
  const [mmError, setMmError] = useState('');
  const status = application?.applicationStatus;
  const bcStatus = application?.blockchainStatus;
  const isCompleted = status === 'COMPLETED';
  const isFailed = status === 'FAILED' || bcStatus === 'SYNC_FAILED' || bcStatus === 'FAILED';
  const isProcessing = status === 'PROCESSING' || bcStatus === 'PENDING' || bcStatus === 'CONFIRMED';

  const steps = [
    { label: 'Pending on ledger', done: bcStatus === 'PENDING' || bcStatus === 'CONFIRMED' || bcStatus === 'SYNCED' },
    { label: 'Confirmed on blockchain', done: bcStatus === 'CONFIRMED' || bcStatus === 'SYNCED' },
    { label: 'Database & registry updated (FINAL)', done: isCompleted && bcStatus === 'SYNCED' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Link2 className="h-4 w-4 text-primary" aria-hidden="true" />
          <span className="text-xs font-semibold text-foreground">
            Blockchain Sync &amp; Completion
          </span>
        </div>
        <TransactionStatusPill status={bcStatus || 'SUBMITTED'} type="blockchain" showIcon />
      </div>

      <div className="rounded-lg border bg-background/50 p-3 space-y-2 text-xs">
        {steps.map((s) => (
          <div key={s.label} className="flex items-center gap-2">
            {s.done ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
            ) : isProcessing ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
            ) : (
              <span className="h-4 w-4 shrink-0 rounded-full border border-border" />
            )}
            <span className={s.done ? 'font-semibold text-foreground' : 'text-muted-foreground'}>
              {s.label}
            </span>
          </div>
        ))}
      </div>

      {isFailed && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Blockchain Sync Failed</AlertTitle>
          <AlertDescription className="text-xs">
            {application.blockchainError || 'Simulated sync failed. Use Retry to complete synchronization.'}
          </AlertDescription>
        </Alert>
      )}

      {isCompleted && (
        <div className="rounded-lg border border-success/30 bg-success/10 p-4 text-xs space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-success-foreground text-sm">Registry Finalized</span>
            <Badge variant="success">Document: FINAL</Badge>
          </div>
          <dl className="divide-y divide-border/50">
            <div className="flex flex-wrap justify-between gap-2 py-1.5">
              <dt className="text-muted-foreground">Registry / Property ID</dt>
              <dd className="font-mono font-semibold text-foreground">
                {application.registryNumber || application.propertyId || '—'}
              </dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2 py-1.5">
              <dt className="text-muted-foreground">Network</dt>
              <dd className="font-medium text-foreground">
                {application.blockchainRecord?.networkName || 'Ethereum Sepolia'}
              </dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2 py-1.5">
              <dt className="text-muted-foreground">Block Number</dt>
              <dd className="font-mono text-foreground">
                {application.blockchainRecord?.blockNumber ?? '—'}
              </dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2 py-1.5">
              <dt className="text-muted-foreground">Gas Used</dt>
              <dd className="font-mono text-foreground">
                {application.blockchainRecord?.gasUsed ?? '—'}
              </dd>
            </div>
            {application.blockchainRecord?.khasraNumber && (
              <div className="flex flex-wrap justify-between gap-2 py-1.5">
                <dt className="text-muted-foreground">Khasra Number</dt>
                <dd className="font-mono text-foreground">
                  {application.blockchainRecord.khasraNumber}
                </dd>
              </div>
            )}
            {application.blockchainRecord?.contractAddress && (
              <div className="flex flex-col gap-0.5 py-1.5">
                <dt className="text-muted-foreground">Contract Address</dt>
                <dd className="font-mono text-[11px] break-all text-foreground">
                  {application.blockchainRecord.contractAddress}
                </dd>
              </div>
            )}
            {application.blockchainRecord?.docHash && (
              <div className="flex flex-col gap-0.5 py-1.5">
                <dt className="text-muted-foreground">Anchored Document Hash</dt>
                <dd className="font-mono text-[11px] break-all text-foreground">
                  {application.blockchainRecord.docHash}
                </dd>
              </div>
            )}
            <div className="flex flex-col gap-1 py-1.5">
              <dt className="text-muted-foreground">Transaction Hash</dt>
              <dd className="flex flex-wrap items-center gap-2 font-mono text-[11px] break-all text-foreground">
                <span>{application.txHash || application.blockchainRecord?.txHash || '—'}</span>
                {(application.txHash || application.blockchainRecord?.txHash) && (
                  <a
                    href={`https://sepolia.etherscan.io/tx/${application.txHash || application.blockchainRecord?.txHash}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-sans text-xs font-medium text-primary hover:underline"
                  >
                    View on Etherscan
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </dd>
            </div>
          </dl>
        </div>
      )}

      {mmError && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>MetaMask Transaction Error</AlertTitle>
          <AlertDescription className="text-xs">{mmError}</AlertDescription>
        </Alert>
      )}

      {!isCompleted && !isProcessing && (
        <div className="space-y-2.5">
          {mmAccount && (
            <p className="font-mono text-[11px] text-muted-foreground">
              Connected MetaMask: <span className="text-foreground">{mmAccount}</span>
            </p>
          )}
          {mmStep && (
            <div className="flex items-center gap-2 text-xs text-primary">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>{mmStep}</span>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {isFailed ? (
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={syncing || mmBusy}
                onClick={() => onStartSync(false)}
                className="gap-1.5 text-xs"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry Blockchain Sync
              </Button>
            ) : (
              <>
                {onMetaMaskConfirm && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={syncing || mmBusy}
                    onClick={async () => {
                      setMmError('');
                      setMmBusy(true);
                      try {
                        const ethereum = window.ethereum;
                        if (!ethereum) {
                          throw new Error(
                            'MetaMask is not installed. Install MetaMask or use Gov Relayer Sync.'
                          );
                        }
                        setMmStep('Connecting MetaMask...');
                        const accounts = await ethereum.request({
                          method: 'eth_requestAccounts',
                        });
                        const account = accounts?.[0];
                        if (!account) throw new Error('No MetaMask account selected.');
                        setMmAccount(account);

                        setMmStep('Authorizing MetaMask address on LandRegistry contract...');
                        await registrarService.grantRelayerRole(account);

                        setMmStep('Preparing contract transaction...');
                        const txData = await registrarService.getAnchorTxData(application.id);
                        const targetChainHex = `0x${Number(txData.chainId || 11155111).toString(16)}`;
                        const currentChain = await ethereum.request({ method: 'eth_chainId' });
                        if (currentChain?.toLowerCase() !== targetChainHex.toLowerCase()) {
                          setMmStep('Switching MetaMask to Sepolia...');
                          await ethereum.request({
                            method: 'wallet_switchEthereumChain',
                            params: [{ chainId: targetChainHex }],
                          });
                        }

                        setMmStep('Waiting for MetaMask signature...');
                        const txHash = await ethereum.request({
                          method: 'eth_sendTransaction',
                          params: [
                            {
                              from: account,
                              to: txData.to,
                              data: txData.data,
                            },
                          ],
                        });

                        setMmStep('Transaction sent. Waiting for block confirmation...');
                        const receipt = await waitForReceipt(ethereum, txHash);
                        if (receipt.status === '0x0') {
                          throw new Error(
                            'On-chain transaction reverted. Make sure this MetaMask address has RELAYER_ROLE on the contract.'
                          );
                        }

                        setMmStep('Saving confirmed record to database...');
                        await onMetaMaskConfirm({
                          txHash,
                          blockNumber: parseInt(receipt.blockNumber, 16),
                          gasUsed: receipt.gasUsed ? String(parseInt(receipt.gasUsed, 16)) : '0',
                          networkName: 'Ethereum Sepolia (MetaMask)',
                        });
                      } catch (err) {
                        const msg = err?.message || 'MetaMask transaction failed.';
                        setMmError(msg);
                        toast.error(msg);
                      } finally {
                        setMmBusy(false);
                        setMmStep('');
                      }
                    }}
                    className="gap-1.5 text-xs"
                  >
                    {mmBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Wallet className="h-3.5 w-3.5" />
                    )}
                    Sign & Anchor with MetaMask
                  </Button>
                )}

                <Button
                  type="button"
                  size="sm"
                  variant={onMetaMaskConfirm ? 'outline' : 'default'}
                  disabled={syncing || mmBusy}
                  onClick={() => onStartSync(false)}
                  className="gap-1.5 text-xs"
                >
                  {onMetaMaskConfirm ? 'Sync via Gov Relayer' : 'Start Blockchain Sync'}
                </Button>

                {!onMetaMaskConfirm && onSimulateFailure && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={syncing}
                    onClick={() => onSimulateFailure?.()}
                    className="text-xs"
                  >
                    Simulate Sync Failure
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
