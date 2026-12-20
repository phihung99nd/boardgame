import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react';
import type { Canvas as R3FCanvas, RootState } from '@react-three/fiber';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { BrutalButton } from './BrutalButton';
import { BrutalCard } from './BrutalCard';
import { cn } from './utils';

type R3FCanvasProps = ComponentProps<typeof R3FCanvas>;

const LazyR3FCanvas = lazy(() =>
  import('@react-three/fiber').then((mod) => ({ default: mod.Canvas }))
);

export function checkWebGLSupport(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    const context =
      canvas.getContext('webgl2') ||
      canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl');
    return Boolean(context);
  } catch {
    return false;
  }
}

export interface SafeThreeCanvasProps extends R3FCanvasProps {
  webglSupportedOverride?: boolean;
  fallback?: ReactNode;
  onContextLost?: () => void;
  containerClassName?: string;
}

export function SafeThreeCanvas({
  webglSupportedOverride,
  fallback,
  onContextLost,
  containerClassName,
  onCreated,
  children,
  ...canvasProps
}: SafeThreeCanvasProps) {
  const [isSupported] = useState<boolean>(() =>
    webglSupportedOverride !== undefined
      ? webglSupportedOverride
      : checkWebGLSupport()
  );
  const [contextLost, setContextLost] = useState(false);
  const [mountKey, setMountKey] = useState(0);

  const rendererRef = useRef<RootState['gl'] | null>(null);
  const cleanupListenersRef = useRef<(() => void) | null>(null);
  const onContextLostRef = useRef(onContextLost);

  useEffect(() => {
    onContextLostRef.current = onContextLost;
  }, [onContextLost]);

  const releaseRenderer = useCallback(() => {
    cleanupListenersRef.current?.();
    cleanupListenersRef.current = null;

    const renderer = rendererRef.current;
    rendererRef.current = null;
    if (!renderer) {
      return;
    }

    try {
      renderer.dispose();
    } catch {
      // Ignore disposal errors when WebGL context is already torn down
    }

    try {
      if (typeof renderer.forceContextLoss === 'function') {
        renderer.forceContextLoss();
      }
    } catch {
      // Ignore forceContextLoss errors on unsupported/lost contexts
    }
  }, []);

  useEffect(() => {
    return () => {
      releaseRenderer();
    };
  }, [releaseRenderer]);

  const handleCreated = useCallback(
    (state: RootState) => {
      cleanupListenersRef.current?.();
      const domElement = state.gl.domElement;
      rendererRef.current = state.gl;

      const handleContextLostEvent = (event: Event) => {
        event.preventDefault();
        setContextLost(true);
        onContextLostRef.current?.();
      };

      const handleContextRestoredEvent = () => {
        setContextLost(false);
      };

      domElement.addEventListener('webglcontextlost', handleContextLostEvent, false);
      domElement.addEventListener(
        'webglcontextrestored',
        handleContextRestoredEvent,
        false
      );

      cleanupListenersRef.current = () => {
        domElement.removeEventListener(
          'webglcontextlost',
          handleContextLostEvent,
          false
        );
        domElement.removeEventListener(
          'webglcontextrestored',
          handleContextRestoredEvent,
          false
        );
      };

      onCreated?.(state);
    },
    [onCreated]
  );

  const effectiveSupported = webglSupportedOverride ?? isSupported;

  if (!effectiveSupported || contextLost) {
    if (fallback) {
      return <>{fallback}</>;
    }

    return (
      <div
        role="alert"
        className={cn(
          'flex h-full w-full items-center justify-center bg-surface-alt p-4',
          containerClassName
        )}
      >
        <BrutalCard elevation="md" className="max-w-md p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border-2 border-border bg-warning text-primary-ink shadow-brutal-sm">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 className="mt-3 font-display text-lg font-bold text-ink">
            {contextLost
              ? 'Mất kết nối đồ họa 3D (WebGL)'
              : 'Thiết bị không hỗ trợ WebGL'}
          </h3>
          <p className="mt-2 text-sm text-ink-muted leading-relaxed">
            {contextLost
              ? 'Ngữ cảnh WebGL vừa bị tạm dừng hoặc quá tải. Bạn có thể bấm nút bên dưới để khởi tạo lại bàn chơi 3D.'
              : 'Trình duyệt hoặc thiết bị hiện tại không hỗ trợ WebGL để hiển thị bàn chơi 3D. Vui lòng bật tăng tốc phần cứng hoặc chọn trò chơi 2D.'}
          </p>
          {contextLost ? (
            <div className="mt-4">
              <BrutalButton
                variant="primary"
                onClick={() => {
                  releaseRenderer();
                  setContextLost(false);
                  setMountKey((prev) => prev + 1);
                }}
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Thử tải lại khung 3D</span>
              </BrutalButton>
            </div>
          ) : null}
        </BrutalCard>
      </div>
    );
  }

  return (
    <div className={cn('h-full w-full overflow-hidden', containerClassName)}>
      <Suspense
        fallback={
          <div className="flex h-full w-full items-center justify-center bg-surface-alt p-4">
            <p className="font-sans text-sm font-bold text-ink">
              Đang tải không gian 3D...
            </p>
          </div>
        }
      >
        <LazyR3FCanvas
          key={mountKey}
          {...canvasProps}
          onCreated={handleCreated}
        >
          {children}
        </LazyR3FCanvas>
      </Suspense>
    </div>
  );
}
