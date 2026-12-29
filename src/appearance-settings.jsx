import { Badge } from "@/components/ui/badge";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { CLASSIC_SKIN, DEFAULT_SKIN, setSkin, useSkin } from "./skin.js";

/**
 * The looks to choose from, the default one first. `id` is the skin id that
 * `setSkin` stores. The previews are static images in public/: a look's own
 * tokens do not exist while the other one is active.
 */
export const APPEARANCE_OPTIONS = [
  {
    id: "neumorphic",
    label: "Soft",
    description: "Raised cards on a warm page.",
    preview: "/appearance-soft.webp",
    alt: "Wardrobe page in the Soft look: garment cards raised from a warm cream page",
  },
  {
    id: CLASSIC_SKIN,
    label: "Classic",
    description: "Flat cards with light shadows.",
    preview: "/appearance-classic.webp",
    alt: "Wardrobe page in the Classic look: light paper cards on a pale page",
  },
];

/** The two choice cards. Presentation only: `AppearanceSettings` wires the skin. */
export function AppearancePicker({ value, onValueChange }) {
  return (
    <section>
      <h3 id="appearance-title" className="m-0 text-base font-semibold text-foreground">Look</h3>
      <p id="appearance-note" className="mt-1 mb-4 text-sm leading-normal text-muted-foreground">
        Changes at once and is remembered in this browser only.
      </p>
      <RadioGroup
        aria-labelledby="appearance-title"
        aria-describedby="appearance-note"
        className="grid-cols-2 gap-3 sm:gap-4"
        value={value}
        onValueChange={onValueChange}
      >
        {APPEARANCE_OPTIONS.map((option) => (
          <FieldLabel key={option.id} htmlFor={`appearance-${option.id}`} className="cursor-pointer *:data-[slot=field]:p-3">
            <Field>
              <img
                src={option.preview}
                alt={option.alt}
                width="560"
                height="402"
                draggable={false}
                className="block h-auto w-full rounded-md border border-border"
              />
              <div className="flex items-start gap-2.5">
                <RadioGroupItem
                  value={option.id}
                  id={`appearance-${option.id}`}
                  // Without these the name would be the whole card, image text included.
                  aria-labelledby={`appearance-${option.id}-name`}
                  aria-describedby={`appearance-${option.id}-description`}
                  // Classic draws the radio with a shadow and a fill, which forced colors drop.
                  className="forced-colors:border-[1.5px] forced-colors:border-[ButtonText] forced-colors:data-checked:border-[Highlight] forced-colors:data-checked:bg-[Highlight] forced-colors:data-checked:forced-color-adjust-none"
                />
                <FieldContent>
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span id={`appearance-${option.id}-name`} className="font-medium">{option.label}</span>
                    {option.id === DEFAULT_SKIN && <Badge variant="secondary" className="h-5 px-2">Default</Badge>}
                  </span>
                  <FieldDescription id={`appearance-${option.id}-description`} className="m-0">{option.description}</FieldDescription>
                </FieldContent>
              </div>
            </Field>
          </FieldLabel>
        ))}
      </RadioGroup>
    </section>
  );
}

/**
 * Settings › Appearance: which look this browser wears. No server call, so it
 * works during archive maintenance, without an AI key and in the desktop app.
 */
export function AppearanceSettings() {
  return <AppearancePicker value={useSkin()} onValueChange={setSkin} />;
}
