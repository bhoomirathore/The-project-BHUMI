import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Check, RotateCcw, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { STAGE_STATES, WORKFLOW_STAGES } from '@/utils/statuses';

function fallbackStageFromStatus(applicationStatus, blockchainStatus) {
  if (applicationStatus === 'COMPLETED') return 7;
  if (
    applicationStatus === 'PROCESSING' ||
    applicationStatus === 'APPROVED' ||
    blockchainStatus === 'PENDING' ||
    blockchainStatus === 'CONFIRMED' ||
    blockchainStatus === 'SYNCED' ||
    blockchainStatus === 'SYNC_FAILED' ||
    blockchainStatus === 'FAILED'
  ) {
    return 7;
  }
  if (applicationStatus === 'UNDER_VERIFICATION') return 2;
  return 1;
}

function StepCircle({ idx, state, isStepError, size = 'md' }) {
  const dim = size === 'md' ? 'h-9 w-9 text-xs' : 'h-7 w-7 text-[0.7rem]';
  const icon = size === 'md' ? 'h-4 w-4' : 'h-3.5 w-3.5';

  const isDone = state === STAGE_STATES.DONE;
  const isCurrent = state === STAGE_STATES.IN_PROGRESS;
  const isReturned = state === STAGE_STATES.RETURNED;

  return (
    <motion.div
      initial={{ scale: 0.8, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: 0.3, delay: idx * 0.04, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        'relative flex shrink-0 items-center justify-center rounded-full border-2 font-bold transition-colors',
        dim,
        isStepError
          ? 'border-destructive bg-destructive text-destructive-foreground'
          : isDone
          ? 'border-success bg-success text-primary-foreground'
          : isCurrent
          ? 'border-primary bg-primary text-primary-foreground'
          : isReturned
          ? 'border-warning bg-warning/20 text-warning-foreground'
          : 'border-border bg-card text-muted-foreground'
      )}
      aria-current={isCurrent ? 'step' : undefined}
    >
      {isCurrent && !isStepError && (
        <span
          className="absolute inset-0 animate-pulse-ring rounded-full bg-primary/30"
          aria-hidden="true"
        />
      )}
      {isStepError ? (
        <X className={icon} aria-hidden="true" />
      ) : isDone ? (
        <Check className={icon} strokeWidth={3} aria-hidden="true" />
      ) : isReturned ? (
        <RotateCcw className={icon} aria-hidden="true" />
      ) : isCurrent ? (
        <span
          className="relative h-2.5 w-2.5 rounded-full bg-primary-foreground"
          aria-hidden="true"
        >
          <span className="absolute inset-0 animate-ping rounded-full bg-primary-foreground/80" />
        </span>
      ) : (
        <span className="relative">{idx + 1}</span>
      )}
    </motion.div>
  );
}

function Connector({ filled, failed, vertical, idx }) {
  const reduce = useReducedMotion();
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-full bg-border',
        vertical ? 'ml-[13px] h-6 w-0.5' : 'mx-1.5 mt-[17px] h-0.5 flex-1'
      )}
      aria-hidden="true"
    >
      <motion.div
        initial={reduce ? false : vertical ? { scaleY: 0 } : { scaleX: 0 }}
        animate={filled ? { scaleX: 1, scaleY: 1 } : vertical ? { scaleY: 0 } : { scaleX: 0 }}
        transition={{ duration: 0.4, delay: 0.08 + idx * 0.06, ease: 'easeOut' }}
        style={{ transformOrigin: vertical ? 'top' : 'left' }}
        className={cn(
          'absolute inset-0 rounded-full',
          failed ? 'bg-destructive' : 'bg-success'
        )}
      />
    </div>
  );
}

export default function MutationStepper({
  applicationStatus = 'SUBMITTED',
  blockchainStatus = null,
  currentStage = null,
  stageStates = null,
  className = '',
}) {
  const activeStage =
    currentStage || fallbackStageFromStatus(applicationStatus, blockchainStatus);

  const isOverallError =
    applicationStatus === 'REJECTED' ||
    applicationStatus === 'RESUBMISSION' ||
    applicationStatus === 'FAILED' ||
    blockchainStatus === 'FAILED' ||
    blockchainStatus === 'SYNC_FAILED';

  const errorLabel =
    applicationStatus === 'REJECTED'
      ? 'Rejected'
      : applicationStatus === 'RESUBMISSION'
      ? 'Resubmission Requested'
      : applicationStatus === 'FAILED' ||
        blockchainStatus === 'FAILED' ||
        blockchainStatus === 'SYNC_FAILED'
      ? 'Sync Failed'
      : '';

  const resolveState = (stageNumber) => {
    if (stageStates && stageStates[stageNumber]) {
      return stageStates[stageNumber];
    }
    if (applicationStatus === 'COMPLETED') return STAGE_STATES.DONE;
    if (stageNumber < activeStage) return STAGE_STATES.DONE;
    if (stageNumber === activeStage) return STAGE_STATES.IN_PROGRESS;
    return STAGE_STATES.NOT_STARTED;
  };

  const labelClass = (state, isStepError) =>
    cn(
      'leading-tight',
      isStepError
        ? 'font-bold text-destructive'
        : state === STAGE_STATES.DONE
        ? 'font-semibold text-success-foreground'
        : state === STAGE_STATES.IN_PROGRESS
        ? 'font-bold text-foreground'
        : state === STAGE_STATES.RETURNED
        ? 'font-semibold text-warning-foreground'
        : 'text-muted-foreground'
    );

  return (
    <div className={cn('w-full rounded-xl border bg-card p-4 shadow-sm sm:p-6', className)}>
      {/* Desktop: horizontal */}
      <ol
        className="relative hidden items-start md:flex"
        aria-label="7-stage registration workflow progress"
      >
        {WORKFLOW_STAGES.map((step, idx) => {
          const state = resolveState(step.number);
          const isStepError = isOverallError && step.number === activeStage;
          return (
            <React.Fragment key={step.key}>
              <li className="z-10 flex max-w-[120px] flex-col items-center text-center">
                <StepCircle idx={idx} state={state} isStepError={isStepError} />
                <span className={cn('mt-2 text-[0.7rem]', labelClass(state, isStepError))}>
                  {step.number}. {step.label}
                </span>
                {state === STAGE_STATES.RETURNED && !isStepError && (
                  <span className="mt-0.5 text-[0.62rem] font-medium text-warning-foreground">
                    Returned
                  </span>
                )}
                {isStepError && errorLabel && (
                  <span className="mt-0.5 text-[0.62rem] font-medium leading-none text-destructive">
                    {errorLabel}
                  </span>
                )}
              </li>
              {idx < WORKFLOW_STAGES.length - 1 && (
                <Connector
                  idx={idx}
                  filled={state === STAGE_STATES.DONE}
                  failed={isOverallError && step.number === activeStage}
                />
              )}
            </React.Fragment>
          );
        })}
      </ol>

      {/* Mobile: vertical */}
      <ol
        className="flex flex-col md:hidden"
        aria-label="7-stage registration workflow progress"
      >
        {WORKFLOW_STAGES.map((step, idx) => {
          const state = resolveState(step.number);
          const isStepError = isOverallError && step.number === activeStage;
          return (
            <li key={step.key} className="flex flex-col">
              <div className="flex items-center gap-3">
                <StepCircle idx={idx} size="sm" state={state} isStepError={isStepError} />
                <div className="flex flex-col">
                  <span className={cn('text-xs', labelClass(state, isStepError))}>
                    {step.number}. {step.label}
                  </span>
                  {state === STAGE_STATES.RETURNED && !isStepError && (
                    <span className="mt-0.5 text-[0.68rem] font-medium text-warning-foreground">
                      Returned
                    </span>
                  )}
                  {isStepError && errorLabel && (
                    <span className="mt-0.5 text-[0.68rem] font-medium text-destructive">
                      {errorLabel}
                    </span>
                  )}
                </div>
              </div>
              {idx < WORKFLOW_STAGES.length - 1 && (
                <Connector
                  vertical
                  idx={idx}
                  filled={state === STAGE_STATES.DONE}
                  failed={isOverallError && step.number === activeStage}
                />
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
