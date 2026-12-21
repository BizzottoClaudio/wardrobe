import { Toaster as Sonner } from "sonner";
import { CheckCircleIcon, InfoIcon, WarningIcon, XCircleIcon, SpinnerIcon } from "@phosphor-icons/react"

const Toaster = ({
  ...props
}) => {
  // No dark theme in Wardrobe (docs/shadcn-migration-issues.md, N16): the CLI
  // reads the theme from next-themes, which without a provider means
  // "system" and dark toasts on a dark OS. Always light.
  return (
    <Sonner
      theme="light"
      className="toaster group"
      icons={{
        success: (
          <CheckCircleIcon className="size-4" />
        ),
        info: (
          <InfoIcon className="size-4" />
        ),
        warning: (
          <WarningIcon className="size-4" />
        ),
        error: (
          <XCircleIcon className="size-4" />
        ),
        loading: (
          <SpinnerIcon className="size-4 animate-spin" />
        ),
      }}
      // Cozy theme (S10). Sonner injects its own unlayered stylesheet, which
      // beats utility classes (N16), so the theme goes through its variables
      // and inline styles: raised paper, no edge line (border = background),
      // 14px corners, the app's warm shadow and Instrument Sans (Sonner
      // otherwise sets a system font on the toaster).
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--popover)",
          "--border-radius": "var(--radius)",
          fontFamily: "inherit",
        }
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast",
        },
        style: {
          boxShadow: "var(--shadow-lg)",
          padding: "16px 18px",
          fontSize: "var(--text-sm)",
          gap: "10px",
        },
      }}
      {...props}
    />
  );
}

export { Toaster }
