import { create } from "zustand";
import { subscribeWithSelector } from "zustand/middleware";

// Define types for our optimized loading store
interface LoadingOperation {
  id: string;
  operation: string;
  isActive: boolean;
  step?: number;
  totalSteps?: number;
  startTime: number;
}

interface OperationHistory {
  operation: string;
  duration: number;
  timestamp: number;
}

interface LoadingState {
  operations: Record<string, LoadingOperation>;
  isLoading: boolean;
  intensiveOperation: {
    isActive: boolean;
    operation: string;
    step: number;
    totalSteps: number;
    startTime?: number;
    estimatedTimeRemaining?: number;
  };
  operationHistory: OperationHistory[];
}

interface LoadingActions {
  startLoading: (id: string, operation: string) => void;
  stopLoading: (id: string) => void;
  startIntensiveOperation: (operation: string, totalSteps: number) => void;
  updateIntensiveOperation: (step: number, operation?: string) => void;
  stopIntensiveOperation: () => void;
  resetAll: () => void;
}

const initialState: LoadingState = {
  operations: {},
  isLoading: false,
  intensiveOperation: {
    isActive: false,
    operation: "",
    step: 0,
    totalSteps: 0,
    startTime: undefined,
    estimatedTimeRemaining: undefined,
  },
  operationHistory: [],
};

// Create the loading store with Zustand
export const useLoadingStore = create<LoadingState & LoadingActions>()(
  (set, get) => ({
    ...initialState,

    startLoading: (id, operation) =>
      set((state) => {
        const operations = {
          ...state.operations,
          [id]: { id, operation, isActive: true, startTime: Date.now() },
        };
        return {
          operations,
          isLoading:
            Object.values(operations).some((op) => op.isActive) ||
            state.intensiveOperation.isActive,
        };
      }),

    stopLoading: (id) =>
      set((state) => {
        const operations = { ...state.operations };
        delete operations[id];
        return {
          operations,
          isLoading:
            Object.values(operations).some((op) => op.isActive) ||
            state.intensiveOperation.isActive,
        };
      }),

    startIntensiveOperation: (operation, totalSteps) =>
      set((state) => ({
        intensiveOperation: {
          isActive: true,
          operation,
          step: 0,
          totalSteps: totalSteps || 5,
        },
        isLoading: true,
      })),

    updateIntensiveOperation: (step, operation) =>
      set((state) => ({
        intensiveOperation: {
          ...state.intensiveOperation,
          step,
          operation: operation || state.intensiveOperation.operation,
        },
      })),

    stopIntensiveOperation: () =>
      set((state) => ({
        intensiveOperation: {
          isActive: false,
          operation: "",
          step: 0,
          totalSteps: 0,
        },
        isLoading: Object.values(state.operations).some((op) => op.isActive),
      })),

    resetAll: () => set(initialState),
  })
);

// Helper to create loading wrappers for async functions
export const withLoading = async <T>(
  id: string,
  operation: string,
  asyncFn: () => Promise<T>
): Promise<T> => {
  const { startLoading, stopLoading } = useLoadingStore.getState();
  try {
    startLoading(id, operation);
    return await asyncFn();
  } finally {
    stopLoading(id);
  }
};
