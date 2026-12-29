/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Piezas de interfaz de ext/ sobre los componentes de Plane (@makeplane/propel, @plane/blocks). Se importan desde
 * "./plane", igual que el resto. Fijan la forma que usa ext/ (nombres y tamaños), así un cambio de la librería de Plane
 * se ajusta acá y no en cada pantalla.
 */
import { useCallback, useLayoutEffect, useRef } from "react";
import type { ComponentProps, InputHTMLAttributes, ReactElement, ReactNode, Ref, TextareaHTMLAttributes } from "react";
import { Tooltip as BaseTooltip } from "@base-ui/react/tooltip";
import { Button as PlaneButton } from "@makeplane/propel/components/button";
import { Icon } from "@makeplane/propel/components/icon";
import { IconButton as PlaneIconButton } from "@makeplane/propel/components/icon-button";
import { TooltipPopup } from "@makeplane/propel/elements/tooltip";
import { cn } from "@plane/utils";
import type { IconType } from "./ui/icons";

/** Alturas de siempre (sm 20 px, lg 28 px). En la librería de Plane esos nombres miden otra cosa. */
const SIZE = { sm: "xs", lg: "md" } as const;
type TSize = keyof typeof SIZE;

type ButtonProps = Omit<ComponentProps<typeof PlaneButton>, "label" | "icon" | "iconPosition" | "size" | "stretch" | "variant"> & {
  children: string;
  variant?: "primary" | "secondary" | "danger";
  size?: TSize;
  prependIcon?: ReactElement;
};

export function Button({ children, variant = "primary", size = "lg", prependIcon, ...props }: ButtonProps) {
  return <PlaneButton {...props} variant={variant} size={SIZE[size]} stretch="auto" label={children} icon={prependIcon && <Icon icon={prependIcon} />} />;
}

type IconButtonProps = Omit<ComponentProps<typeof PlaneIconButton>, "icon" | "size"> & { icon: IconType; size?: TSize };

/** Botón de solo ícono. `aria-label` es obligatorio y se ve al pasar el mouse. */
export function IconButton({ icon, size = "sm", ...props }: IconButtonProps) {
  return <PlaneIconButton {...props} size={SIZE[size]} icon={<Icon icon={icon} />} />;
}

export const TOAST_TYPE = { SUCCESS: "success", ERROR: "error", WARNING: "warning" } as const;

type TooltipProps = {
  tooltipHeading?: string;
  /** Admite varias líneas ("\n"): el Tooltip de Plane solo acepta un texto corrido. */
  tooltipContent: ReactNode;
  align?: "start" | "center" | "end";
  disabled?: boolean;
  children: ReactElement;
};

export function Tooltip({ tooltipHeading, tooltipContent, align = "center", disabled = false, children }: TooltipProps) {
  return (
    <BaseTooltip.Root disabled={disabled}>
      <BaseTooltip.Trigger delay={300} render={children} />
      <BaseTooltip.Portal>
        <BaseTooltip.Positioner side="top" align={align} sideOffset={8} className="z-50">
          <BaseTooltip.Popup role="tooltip" render={<TooltipPopup layout={tooltipHeading ? "stacked" : "single"} />}>
            {tooltipHeading && <span className="text-body-xs-medium">{tooltipHeading}</span>}
            <span className="whitespace-pre-line">{tooltipContent}</span>
          </BaseTooltip.Popup>
        </BaseTooltip.Positioner>
      </BaseTooltip.Portal>
    </BaseTooltip.Root>
  );
}

// Los campos de la librería de Plane no aceptan clases propias (alto, ancho): estos son <input> y <textarea> comunes con
// los colores del tema.
const FIELD = "rounded-md border-[0.5px] bg-layer-2 px-3 py-2 text-13 focus:outline-none";
const border = (hasError?: boolean) => (hasError ? "border-danger-strong" : "border-subtle-1");

type InputProps = InputHTMLAttributes<HTMLInputElement> & { hasError?: boolean; ref?: Ref<HTMLInputElement> };

export function Input({ hasError, className, type = "text", autoComplete = "off", ...props }: InputProps) {
  return <input {...props} type={type} autoComplete={autoComplete} className={cn("block placeholder-tertiary", FIELD, border(hasError), className)} />;
}

type TextAreaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { hasError?: boolean };

/** Crece con el texto. */
export function TextArea({ hasError, className, value, ...props }: TextAreaProps) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const fit = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${el.scrollHeight}px`;
  }, []);
  useLayoutEffect(fit, [fit, value]);
  return <textarea {...props} ref={ref} value={value} className={cn("no-scrollbar w-full placeholder-tertiary", FIELD, border(hasError), className)} />;
}
