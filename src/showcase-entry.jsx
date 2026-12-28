// Dev-only showcase of the shadcn/ui components in src/components/ui/
// (docs/shadcn-migration-plan.md, S09; cozy theme in S10). Served by `npm run dev` at
// /showcase.html, like the prototype*.html pages; it is not a build input.
//
// Same stylesheet order as main.jsx: the Tailwind entry first, so the layer
// order is declared before any legacy CSS (docs/shadcn-migration-issues.md,
// N5); then styles.css, which holds the app tokens the shadcn variables point
// at and loads Instrument Sans (@fontsource-variable/instrument-sans, N13).
import "./index.css";
import "./legacy-compat.css";
import React from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import "./skins/neumorphic/index.css";
import { toast } from "sonner";
import {
  BellIcon,
  CaretDownIcon,
  CaretRightIcon,
  CheckCircleIcon,
  CloudArrowUpIcon,
  CopyIcon,
  DotsThreeIcon,
  DownloadSimpleIcon,
  GearIcon,
  GridFourIcon,
  HardDrivesIcon,
  HeartIcon,
  ImagesIcon,
  InfoIcon,
  MagnifyingGlassIcon,
  PencilSimpleIcon,
  PlusIcon,
  RowsIcon,
  SparkleIcon,
  SquaresFourIcon,
  TShirtIcon,
  TextBIcon,
  TextItalicIcon,
  TextUnderlineIcon,
  TrashIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";

import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSeparator,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "@/components/ui/native-select";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Progress, ProgressLabel, ProgressValue } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarRail,
  SidebarSeparator,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { Slider } from "@/components/ui/slider";
import { Toaster } from "@/components/ui/sonner";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Toggle } from "@/components/ui/toggle";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

// The classes `focus-visible:` adds in the cozy theme (S10), applied
// statically so the two focus rings of the app can be compared without
// tabbing: pressables get a 2px --brand-warm outline offset by 2px
// (.primary-button), fields rise to --card with a 1px --brand-warm edge and
// the 3px --ring-focus halo (.field input:focus).
const FOCUS = "outline-solid outline-2 outline-offset-2 outline-ring";
const FIELD_FOCUS = "bg-card inset-ring-1 inset-ring-ring ring-3 ring-ring/12";

const SECTIONS = [
  { id: "buttons", title: "Buttons and badges" },
  { id: "inputs", title: "Text fields" },
  { id: "choices", title: "Choices" },
  { id: "toggles", title: "Toggles and sliders" },
  { id: "surfaces", title: "Cards and alerts" },
  { id: "feedback", title: "Progress and loading" },
  { id: "layout", title: "Tabs, scroll and collapsible" },
  { id: "overlays", title: "Dialogs and sheets" },
  { id: "menus", title: "Popovers, menus and tooltips" },
  { id: "toasts", title: "Toasts" },
];

const SEASONS = [
  { label: "Spring", value: "spring" },
  { label: "Summer", value: "summer" },
  { label: "Autumn", value: "autumn" },
  { label: "Winter", value: "winter" },
];

const CATEGORIES = ["Tops", "Bottoms", "Dresses", "Outerwear", "Shoes", "Bags", "Accessories", "Jewelry", "Activewear", "Sleepwear", "Swimwear", "Hats"];

function Section({ id, title, description, children }) {
  return (
    <section id={id} className="flex scroll-mt-24 flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold text-foreground">{title}</h2>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      <div className="flex flex-col gap-8">{children}</div>
    </section>
  );
}

function Row({ label, children, className = "" }) {
  return (
    <div className="flex flex-col gap-3">
      <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</span>
      <div className={`flex flex-wrap items-center gap-3 ${className}`}>{children}</div>
    </div>
  );
}

function Grid({ children }) {
  return <div className="grid gap-x-6 gap-y-7 *:min-w-0 sm:grid-cols-2 lg:grid-cols-3">{children}</div>;
}

// ─── Sidebar ─────────────────────────────────────────────────────────────────

const VIEWS = [
  { label: "Wardrobe", icon: TShirtIcon, active: true },
  { label: "Overview", icon: SquaresFourIcon },
  { label: "Inspo", icon: SparkleIcon },
];

const SETTINGS_TABS = [
  { label: "AI", icon: SparkleIcon },
  { label: "Cloud backup", icon: CloudArrowUpIcon },
  { label: "Local backup", icon: HardDrivesIcon },
];

function ShowcaseSidebar() {
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" tooltip="Wardrobe">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                <TShirtIcon weight="bold" />
              </span>
              <span className="flex flex-col leading-tight">
                <span className="font-semibold">Wardrobe</span>
                <span className="text-xs text-muted-foreground">UI showcase</span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Views</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {VIEWS.map(({ label, icon: Icon, active }) => (
                <SidebarMenuItem key={label}>
                  <SidebarMenuButton isActive={active} tooltip={label}>
                    <Icon />
                    <span>{label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
              <SidebarMenuItem>
                <SidebarMenuButton disabled tooltip="Disabled">
                  <ImagesIcon />
                  <span>Disabled item</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarSeparator />
        {/* Text-only links: hidden in the icon rail, where they have no icon. */}
        <SidebarGroup className="group-data-[collapsible=icon]:hidden">
          <SidebarGroupLabel>Sections</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {SECTIONS.map(({ id, title }) => (
                <SidebarMenuItem key={id}>
                  <SidebarMenuButton size="sm" render={<a href={`#${id}`} />}>
                    <span>{title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Loading</SidebarGroupLabel>
          <SidebarMenu>
            <SidebarMenuItem><SidebarMenuSkeleton showIcon /></SidebarMenuItem>
            <SidebarMenuItem><SidebarMenuSkeleton /></SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <Collapsible defaultOpen className="group/collapsible">
            <SidebarMenuItem>
              <CollapsibleTrigger render={<SidebarMenuButton tooltip="Settings" />}>
                <GearIcon />
                <span>Settings</span>
                <CaretRightIcon className="ml-auto transition-transform group-data-open/collapsible:rotate-90" />
              </CollapsibleTrigger>
              <SidebarMenuBadge className="right-8">T</SidebarMenuBadge>
              <CollapsibleContent>
                <SidebarMenuSub>
                  {SETTINGS_TABS.map(({ label, icon: Icon }) => (
                    <SidebarMenuSubItem key={label}>
                      <SidebarMenuSubButton render={<button type="button" />}>
                        <Icon />
                        <span>{label}</span>
                      </SidebarMenuSubButton>
                    </SidebarMenuSubItem>
                  ))}
                </SidebarMenuSub>
              </CollapsibleContent>
            </SidebarMenuItem>
          </Collapsible>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

// ─── Sections ────────────────────────────────────────────────────────────────

const BUTTON_VARIANTS = ["default", "secondary", "outline", "ghost", "destructive", "link"];

function ButtonsSection() {
  return (
    <Section id="buttons" title="Buttons and badges" description="Every variant at rest and disabled, the focus ring applied statically, every size, icons and a busy state. Hover them to see the hover colour.">
      <Row label="Variants">
        {BUTTON_VARIANTS.map((variant) => <Button key={variant} variant={variant}>{variant === "default" ? "Save look" : variant[0].toUpperCase() + variant.slice(1)}</Button>)}
      </Row>
      <Row label="Disabled">
        {BUTTON_VARIANTS.map((variant) => <Button key={variant} variant={variant} disabled>{variant === "default" ? "Save look" : variant[0].toUpperCase() + variant.slice(1)}</Button>)}
      </Row>
      <Row label="Focused (simulated)">
        {BUTTON_VARIANTS.slice(0, 5).map((variant) => <Button key={variant} variant={variant} className={FOCUS}>{variant[0].toUpperCase() + variant.slice(1)}</Button>)}
        <Button variant="outline" aria-invalid="true">Invalid</Button>
      </Row>
      <Row label="Sizes">
        <Button size="xs">Extra small</Button>
        <Button size="sm">Small</Button>
        <Button>Default</Button>
        <Button size="lg">Large</Button>
      </Row>
      <Row label="Icons">
        <Button><PlusIcon data-icon="inline-start" />Import</Button>
        <Button variant="outline">Download<DownloadSimpleIcon data-icon="inline-end" /></Button>
        <Button size="icon-xs" variant="outline" aria-label="Edit"><PencilSimpleIcon /></Button>
        <Button size="icon-sm" variant="ghost" aria-label="Favourite"><HeartIcon /></Button>
        <Button size="icon" variant="secondary" aria-label="More"><DotsThreeIcon /></Button>
        <Button size="icon-lg" variant="destructive" aria-label="Delete"><TrashIcon /></Button>
      </Row>
      <Row label="Busy">
        <Button disabled><Spinner data-icon="inline-start" />Generating</Button>
        <Button variant="outline" disabled><Spinner data-icon="inline-start" />Uploading</Button>
      </Row>
      <Row label="Badges">
        <Badge>New</Badge>
        <Badge variant="secondary">Summer</Badge>
        <Badge variant="outline">Linen</Badge>
        <Badge variant="ghost">Ghost</Badge>
        <Badge variant="destructive">Failed</Badge>
        <Badge variant="link" render={<a href="#buttons" />}>Link</Badge>
        <Badge variant="secondary"><CheckCircleIcon data-icon="inline-start" />Synced</Badge>
        <Badge variant="outline"><Spinner data-icon="inline-start" />Syncing</Badge>
      </Row>
    </Section>
  );
}

function InputsSection() {
  return (
    <Section id="inputs" title="Text fields" description="Input, Textarea and Label, alone and inside Field with description and error.">
      <Grid>
        <Field>
          <FieldLabel htmlFor="sc-name">Name</FieldLabel>
          <Input id="sc-name" placeholder="Linen shirt" />
          <FieldDescription>Shown on the gallery card.</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor="sc-brand">Brand</FieldLabel>
          <Input id="sc-brand" defaultValue="Arket" />
        </Field>
        <Field>
          <FieldLabel htmlFor="sc-focus">Focused (simulated)</FieldLabel>
          <Input id="sc-focus" defaultValue="Wool coat" className={FIELD_FOCUS} />
        </Field>
        <Field data-disabled="true">
          <FieldLabel htmlFor="sc-disabled">Disabled</FieldLabel>
          <Input id="sc-disabled" defaultValue="Managed by the desktop app" disabled />
        </Field>
        <Field data-invalid="true">
          <FieldLabel htmlFor="sc-key">API key</FieldLabel>
          <Input id="sc-key" type="password" defaultValue="sk-not-valid" aria-invalid="true" />
          <FieldError>The key was rejected by the provider.</FieldError>
        </Field>
        <Field>
          <FieldLabel htmlFor="sc-search">Search</FieldLabel>
          <div className="relative">
            <MagnifyingGlassIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input id="sc-search" type="search" placeholder="Search pieces" className="pl-9" />
          </div>
        </Field>
      </Grid>
      <Grid>
        <Field>
          <FieldLabel htmlFor="sc-notes">Notes</FieldLabel>
          <Textarea id="sc-notes" placeholder="How does it fit? What do you wear it with?" />
        </Field>
        <Field data-disabled="true">
          <FieldLabel htmlFor="sc-notes-disabled">Disabled</FieldLabel>
          <Textarea id="sc-notes-disabled" defaultValue="Read-only notes" disabled />
        </Field>
        <Field data-invalid="true">
          <FieldLabel htmlFor="sc-notes-invalid">Prompt</FieldLabel>
          <Textarea id="sc-notes-invalid" aria-invalid="true" defaultValue="" />
          <FieldError>Describe the look in a few words.</FieldError>
        </Field>
      </Grid>
      <Row label="Label alone">
        <Label htmlFor="sc-name">Plain label</Label>
      </Row>
    </Section>
  );
}

function SeasonSelect({ size, disabled, invalid, placeholder = "Choose a season", className, defaultValue }) {
  return (
    <Select items={SEASONS} defaultValue={defaultValue} disabled={disabled}>
      <SelectTrigger size={size} aria-invalid={invalid || undefined} className={className}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectLabel>Seasons</SelectLabel>
          {SEASONS.map((season) => <SelectItem key={season.value} value={season.value}>{season.label}</SelectItem>)}
        </SelectGroup>
        <SelectSeparator />
        <SelectGroup>
          <SelectItem value="all" disabled>All year (disabled)</SelectItem>
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}

function ChoicesSection() {
  return (
    <Section id="choices" title="Choices" description="Select (Base UI popup), NativeSelect (the system picker, for phones), Checkbox and RadioGroup.">
      <Row label="Select">
        <SeasonSelect />
        <SeasonSelect defaultValue="autumn" />
        <SeasonSelect size="sm" defaultValue="summer" />
        <SeasonSelect defaultValue="winter" className={FIELD_FOCUS} />
        <SeasonSelect disabled defaultValue="spring" />
        <SeasonSelect invalid />
      </Row>
      <Row label="Native select">
        <NativeSelect defaultValue="" aria-label="Category">
          <NativeSelectOption value="" disabled>Choose a category</NativeSelectOption>
          <NativeSelectOptGroup label="Clothing">
            <NativeSelectOption value="tops">Tops</NativeSelectOption>
            <NativeSelectOption value="bottoms">Bottoms</NativeSelectOption>
          </NativeSelectOptGroup>
          <NativeSelectOptGroup label="Extras">
            <NativeSelectOption value="shoes">Shoes</NativeSelectOption>
            <NativeSelectOption value="bags">Bags</NativeSelectOption>
          </NativeSelectOptGroup>
        </NativeSelect>
        <NativeSelect size="sm" defaultValue="tops" aria-label="Category, small">
          <NativeSelectOption value="tops">Tops</NativeSelectOption>
          <NativeSelectOption value="bottoms">Bottoms</NativeSelectOption>
        </NativeSelect>
        <NativeSelect disabled defaultValue="tops" aria-label="Category, disabled">
          <NativeSelectOption value="tops">Disabled</NativeSelectOption>
        </NativeSelect>
        <NativeSelect aria-invalid="true" defaultValue="" aria-label="Category, invalid">
          <NativeSelectOption value="">Invalid</NativeSelectOption>
        </NativeSelect>
      </Row>
      <Grid>
        <FieldSet>
          <FieldLegend variant="label">Checkbox</FieldLegend>
          <FieldGroup className="gap-3">
            <Field orientation="horizontal">
              <Checkbox id="sc-check-1" />
              <FieldLabel htmlFor="sc-check-1">Unchecked</FieldLabel>
            </Field>
            <Field orientation="horizontal">
              <Checkbox id="sc-check-2" defaultChecked />
              <FieldLabel htmlFor="sc-check-2">Checked</FieldLabel>
            </Field>
            <Field orientation="horizontal" data-disabled="true">
              <Checkbox id="sc-check-3" disabled />
              <FieldLabel htmlFor="sc-check-3">Disabled</FieldLabel>
            </Field>
            <Field orientation="horizontal" data-disabled="true">
              <Checkbox id="sc-check-4" disabled defaultChecked />
              <FieldLabel htmlFor="sc-check-4">Disabled, checked</FieldLabel>
            </Field>
            <Field orientation="horizontal" data-invalid="true">
              <Checkbox id="sc-check-5" aria-invalid="true" />
              <FieldLabel htmlFor="sc-check-5">Invalid</FieldLabel>
            </Field>
          </FieldGroup>
        </FieldSet>
        <FieldSet>
          <FieldLegend variant="label">Radio group</FieldLegend>
          <RadioGroup defaultValue="medium">
            <Field orientation="horizontal">
              <RadioGroupItem value="medium" id="sc-radio-1" />
              <FieldLabel htmlFor="sc-radio-1">Standard quality</FieldLabel>
            </Field>
            <Field orientation="horizontal">
              <RadioGroupItem value="high" id="sc-radio-2" />
              <FieldLabel htmlFor="sc-radio-2">Premium quality</FieldLabel>
            </Field>
            <Field orientation="horizontal" data-disabled="true">
              <RadioGroupItem value="max" id="sc-radio-3" disabled />
              <FieldLabel htmlFor="sc-radio-3">Max (disabled)</FieldLabel>
            </Field>
          </RadioGroup>
        </FieldSet>
        <FieldSet>
          <FieldLegend variant="label">Choice cards</FieldLegend>
          <RadioGroup defaultValue="r2">
            <FieldLabel htmlFor="sc-provider-r2">
              <Field orientation="horizontal">
                <FieldContent>
                  <span className="font-medium">Cloudflare R2</span>
                  <FieldDescription>Automatic sync, latest snapshot.</FieldDescription>
                </FieldContent>
                <RadioGroupItem value="r2" id="sc-provider-r2" />
              </Field>
            </FieldLabel>
            <FieldLabel htmlFor="sc-provider-drive">
              <Field orientation="horizontal">
                <FieldContent>
                  <span className="font-medium">Google Drive</span>
                  <FieldDescription>Restore only.</FieldDescription>
                </FieldContent>
                <RadioGroupItem value="drive" id="sc-provider-drive" />
              </Field>
            </FieldLabel>
          </RadioGroup>
        </FieldSet>
      </Grid>
    </Section>
  );
}

function TogglesSection() {
  return (
    <Section id="toggles" title="Toggles and sliders" description="Switch, Toggle, ToggleGroup and Slider.">
      <Grid>
        <FieldGroup className="gap-3">
          <Field orientation="horizontal">
            <Switch id="sc-switch-1" />
            <FieldLabel htmlFor="sc-switch-1">Off</FieldLabel>
          </Field>
          <Field orientation="horizontal">
            <Switch id="sc-switch-2" defaultChecked />
            <FieldLabel htmlFor="sc-switch-2">On</FieldLabel>
          </Field>
          <Field orientation="horizontal">
            <Switch id="sc-switch-3" size="sm" defaultChecked />
            <FieldLabel htmlFor="sc-switch-3">Small</FieldLabel>
          </Field>
          <Field orientation="horizontal" data-disabled="true">
            <Switch id="sc-switch-4" disabled />
            <FieldLabel htmlFor="sc-switch-4">Disabled</FieldLabel>
          </Field>
          <Field orientation="horizontal" data-disabled="true">
            <Switch id="sc-switch-5" disabled defaultChecked />
            <FieldLabel htmlFor="sc-switch-5">Disabled, on</FieldLabel>
          </Field>
        </FieldGroup>
        <Field orientation="horizontal" className="items-start">
          <FieldContent>
            <FieldLabel htmlFor="sc-switch-sync">Sync with Cloudflare R2</FieldLabel>
            <FieldDescription>Uploads a snapshot after every change to the archive.</FieldDescription>
          </FieldContent>
          <Switch id="sc-switch-sync" defaultChecked />
        </Field>
        <div className="flex flex-col gap-6">
          <Field>
            <FieldLabel>Warmth</FieldLabel>
            <Slider defaultValue={[40]} aria-label="Warmth" />
          </Field>
          <Field>
            <FieldLabel>Price range</FieldLabel>
            <Slider defaultValue={[20, 70]} aria-label="Price range" />
          </Field>
          <Field data-disabled="true">
            <FieldLabel>Disabled</FieldLabel>
            <Slider defaultValue={[60]} disabled aria-label="Disabled slider" />
          </Field>
        </div>
      </Grid>
      <Row label="Toggle">
        <Toggle aria-label="Bold"><TextBIcon /></Toggle>
        <Toggle aria-label="Italic" defaultPressed><TextItalicIcon /></Toggle>
        <Toggle variant="outline" aria-label="Underline"><TextUnderlineIcon /></Toggle>
        <Toggle variant="outline" defaultPressed><HeartIcon data-icon="inline-start" />Favourite</Toggle>
        <Toggle size="sm" variant="outline">Small</Toggle>
        <Toggle size="lg" variant="outline">Large</Toggle>
        <Toggle disabled variant="outline">Disabled</Toggle>
      </Row>
      <Row label="Toggle group">
        <ToggleGroup defaultValue={["grid"]} variant="outline" aria-label="Layout">
          <ToggleGroupItem value="grid" aria-label="Grid"><GridFourIcon /></ToggleGroupItem>
          <ToggleGroupItem value="rows" aria-label="Rows"><RowsIcon /></ToggleGroupItem>
          <ToggleGroupItem value="tiles" aria-label="Tiles"><SquaresFourIcon /></ToggleGroupItem>
        </ToggleGroup>
        <ToggleGroup multiple defaultValue={["bold", "italic"]} aria-label="Text style">
          <ToggleGroupItem value="bold" aria-label="Bold"><TextBIcon /></ToggleGroupItem>
          <ToggleGroupItem value="italic" aria-label="Italic"><TextItalicIcon /></ToggleGroupItem>
          <ToggleGroupItem value="underline" aria-label="Underline"><TextUnderlineIcon /></ToggleGroupItem>
        </ToggleGroup>
        <ToggleGroup defaultValue={["all"]} variant="outline" spacing={0} aria-label="Filter">
          <ToggleGroupItem value="all">All</ToggleGroupItem>
          <ToggleGroupItem value="worn">Worn</ToggleGroupItem>
          <ToggleGroupItem value="unworn">Unworn</ToggleGroupItem>
          <ToggleGroupItem value="archived" disabled>Archived</ToggleGroupItem>
        </ToggleGroup>
      </Row>
    </Section>
  );
}

function SurfacesSection() {
  return (
    <Section id="surfaces" title="Cards and alerts" description="Card in both sizes and Alert in both variants, with icon and action.">
      <Grid>
        <Card>
          <CardHeader>
            <CardTitle>Linen shirt</CardTitle>
            <CardDescription>Tops · Summer</CardDescription>
            <CardAction>
              <Button size="icon-sm" variant="ghost" aria-label="More"><DotsThreeIcon /></Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            <p>Worn 12 times. Pairs well with the wide-leg trousers and the woven bag.</p>
          </CardContent>
          <CardFooter className="gap-2">
            <Button size="sm">Wear today</Button>
            <Button size="sm" variant="outline">Edit</Button>
          </CardFooter>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardTitle>Small card</CardTitle>
            <CardDescription>size="sm" tightens the spacing.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Badge variant="secondary">Cotton</Badge>
            <Badge variant="secondary">Navy</Badge>
            <Badge variant="outline">Office</Badge>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Local backup</CardTitle>
            <CardDescription>Download the whole archive as a .zip.</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground">412 pieces, 38 outfits, 1.2 GB.</p>
          </CardContent>
          <CardFooter>
            <Button className="w-full"><DownloadSimpleIcon data-icon="inline-start" />Download backup</Button>
          </CardFooter>
        </Card>
      </Grid>
      <div className="grid gap-4 lg:grid-cols-2">
        <Alert>
          <InfoIcon />
          <AlertTitle>Maintenance in progress</AlertTitle>
          <AlertDescription>The archive is being restored. Changes are paused until it finishes.</AlertDescription>
        </Alert>
        <Alert variant="destructive">
          <WarningCircleIcon />
          <AlertTitle>Connection failed</AlertTitle>
          <AlertDescription>The bucket rejected the credentials. Check the access key and try again.</AlertDescription>
        </Alert>
        <Alert variant="success">
          <CheckCircleIcon />
          <AlertTitle>Backup ready</AlertTitle>
          <AlertDescription>Saved 2 minutes ago.</AlertDescription>
          <AlertAction>
            <Button size="xs" variant="outline">Open</Button>
          </AlertAction>
        </Alert>
        <Alert>
          <AlertTitle>Without an icon</AlertTitle>
          <AlertDescription>Title and description only.</AlertDescription>
        </Alert>
      </div>
    </Section>
  );
}

function FeedbackSection() {
  return (
    <Section id="feedback" title="Progress and loading" description="Progress (with label, value and indeterminate), Spinner, Empty, Skeleton and Separator.">
      <Grid>
        <Progress value={64}>
          <ProgressLabel>Uploading photos</ProgressLabel>
          <ProgressValue />
        </Progress>
        <Progress value={12} aria-label="Early progress" />
        <Progress value={100}>
          <ProgressLabel>Snapshot complete</ProgressLabel>
          <ProgressValue />
        </Progress>
        <Progress value={null}>
          <ProgressLabel>Preparing (indeterminate)</ProgressLabel>
        </Progress>
      </Grid>
      <Row label="Spinner">
        <Spinner />
        <Spinner className="size-6" />
        <Spinner className="size-8 text-primary" />
        <span className="flex items-center gap-2 text-sm text-muted-foreground"><Spinner />Loading the archive…</span>
      </Row>
      <Row label="Empty">
        <Empty className="bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon"><TShirtIcon /></EmptyMedia>
            <EmptyTitle>No pieces yet</EmptyTitle>
            <EmptyDescription>Drop, paste, or add a photo to import your first piece.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </Row>
      <Row label="Skeleton" className="items-start">
        <div className="flex items-center gap-3">
          <Skeleton className="size-12 rounded-full" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-4 w-28" />
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <Skeleton className="aspect-[3/4] w-28 rounded-xl" />
          <Skeleton className="h-3 w-20" />
        </div>
        <div className="flex flex-col gap-2">
          <Skeleton className="aspect-[3/4] w-28 rounded-xl" />
          <Skeleton className="h-3 w-16" />
        </div>
      </Row>
      <Row label="Separator">
        <div className="flex w-full max-w-sm flex-col gap-3 text-sm">
          <span>Above</span>
          <Separator />
          <div className="flex h-5 items-center gap-3">
            <span>Tops</span>
            <Separator orientation="vertical" />
            <span>Bottoms</span>
            <Separator orientation="vertical" />
            <span>Shoes</span>
          </div>
        </div>
      </Row>
    </Section>
  );
}

function LayoutSection() {
  return (
    <Section id="layout" title="Tabs, scroll and collapsible" description="Tabs in the default, line and vertical styles; ScrollArea in both directions; Collapsible.">
      <div className="grid gap-6 lg:grid-cols-2">
        <Tabs defaultValue="ai">
          <TabsList>
            <TabsTrigger value="ai">AI</TabsTrigger>
            <TabsTrigger value="local">Local backup</TabsTrigger>
            <TabsTrigger value="cloud">Cloud backup</TabsTrigger>
          </TabsList>
          <TabsContent value="ai" className="pt-3 text-sm text-muted-foreground">Provider, keys and reference photos.</TabsContent>
          <TabsContent value="local" className="pt-3 text-sm text-muted-foreground">Download or restore a .zip of the archive.</TabsContent>
          <TabsContent value="cloud" className="pt-3 text-sm text-muted-foreground">Google Drive or Cloudflare R2.</TabsContent>
        </Tabs>
        <Tabs defaultValue="pieces">
          <TabsList variant="line">
            <TabsTrigger value="pieces">Pieces</TabsTrigger>
            <TabsTrigger value="outfits">Outfits</TabsTrigger>
            <TabsTrigger value="sheets" disabled>Cheat sheets</TabsTrigger>
          </TabsList>
          <TabsContent value="pieces" className="pt-3 text-sm text-muted-foreground">Line style, with a disabled tab.</TabsContent>
          <TabsContent value="outfits" className="pt-3 text-sm text-muted-foreground">Outfits panel.</TabsContent>
        </Tabs>
        <Tabs defaultValue="colors" orientation="vertical" className="flex-row">
          <TabsList>
            <TabsTrigger value="colors">Colors</TabsTrigger>
            <TabsTrigger value="tags">Tags</TabsTrigger>
            <TabsTrigger value="care">Care</TabsTrigger>
          </TabsList>
          <TabsContent value="colors" className="px-4 text-sm text-muted-foreground">Vertical tabs.</TabsContent>
          <TabsContent value="tags" className="px-4 text-sm text-muted-foreground">Tags panel.</TabsContent>
          <TabsContent value="care" className="px-4 text-sm text-muted-foreground">Care panel.</TabsContent>
        </Tabs>
        <Collapsible className="flex flex-col gap-2">
          <CollapsibleTrigger render={<Button variant="outline" className="w-fit" />}>
            Advanced settings
            <CaretDownIcon data-icon="inline-end" />
          </CollapsibleTrigger>
          <CollapsibleContent>
            {/* Padding on an inner box: the panel animates its height to 0. */}
            <div className="rounded-lg bg-muted p-5 text-sm text-muted-foreground">
              Image route, input fidelity and the modeled-photo tiers live here.
            </div>
          </CollapsibleContent>
        </Collapsible>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <ScrollArea className="h-48 min-w-0 rounded-xl bg-card shadow-sm">
          <div className="flex flex-col p-4">
            <span className="mb-2 text-sm font-medium">Categories</span>
            {CATEGORIES.map((name, index) => (
              <React.Fragment key={name}>
                {index > 0 ? <Separator className="my-2" /> : null}
                <span className="text-sm">{name}</span>
              </React.Fragment>
            ))}
          </div>
        </ScrollArea>
        <ScrollArea className="w-full min-w-0 rounded-xl bg-card shadow-sm">
          <div className="flex w-max gap-3 p-4">
            {CATEGORIES.map((name) => (
              <div key={name} className="flex aspect-[3/4] w-28 shrink-0 items-end rounded-xl bg-secondary p-3 text-sm font-medium">{name}</div>
            ))}
          </div>
          <ScrollBar orientation="horizontal" />
        </ScrollArea>
      </div>
    </Section>
  );
}

function OverlaysSection() {
  return (
    <Section id="overlays" title="Dialogs and sheets" description="Dialog, AlertDialog, Sheet on every side and the Base UI Drawer (swipe to dismiss).">
      <Row label="Dialog">
        <Dialog>
          <DialogTrigger render={<Button variant="outline" />}>Edit piece</DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Edit piece</DialogTitle>
              <DialogDescription>Change the name and the notes shown on the card.</DialogDescription>
            </DialogHeader>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="sc-dialog-name">Name</FieldLabel>
                <Input id="sc-dialog-name" defaultValue="Linen shirt" />
              </Field>
              <Field>
                <FieldLabel htmlFor="sc-dialog-notes">Notes</FieldLabel>
                <Textarea id="sc-dialog-notes" defaultValue="Runs a little large." />
              </Field>
            </FieldGroup>
            <DialogFooter>
              <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
              <DialogClose render={<Button />}>Save</DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Dialog>
          <DialogTrigger render={<Button variant="ghost" />}>Dialog without close button</DialogTrigger>
          <DialogContent showCloseButton={false}>
            <DialogHeader>
              <DialogTitle>Archive changed</DialogTitle>
              <DialogDescription>Another installation published a newer snapshot.</DialogDescription>
            </DialogHeader>
            <DialogFooter showCloseButton>
              <Button>Review</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </Row>
      <Row label="Alert dialog">
        <AlertDialog>
          <AlertDialogTrigger render={<Button variant="destructive" />}>Delete piece</AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this piece?</AlertDialogTitle>
              <AlertDialogDescription>It disappears from the gallery and from 3 outfits. This cannot be undone.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction variant="destructive">Delete</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <AlertDialog>
          <AlertDialogTrigger render={<Button variant="outline" />}>Small, with media</AlertDialogTrigger>
          <AlertDialogContent size="sm">
            <AlertDialogHeader>
              <AlertDialogMedia><CloudArrowUpIcon /></AlertDialogMedia>
              <AlertDialogTitle>Restore from R2?</AlertDialogTitle>
              <AlertDialogDescription>The local archive is replaced by the cloud copy.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Not now</AlertDialogCancel>
              <AlertDialogAction>Restore</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </Row>
      <Row label="Sheet">
        {["right", "left", "top", "bottom"].map((side) => (
          <Sheet key={side}>
            <SheetTrigger render={<Button variant="outline" />}>{side[0].toUpperCase() + side.slice(1)}</SheetTrigger>
            <SheetContent side={side}>
              <SheetHeader>
                <SheetTitle>Filters</SheetTitle>
                <SheetDescription>A sheet from the {side} edge.</SheetDescription>
              </SheetHeader>
              <div className="flex flex-col gap-4 px-7">
                <Field orientation="horizontal">
                  <Checkbox id={`sc-sheet-${side}`} defaultChecked />
                  <FieldLabel htmlFor={`sc-sheet-${side}`}>Only pieces worn this year</FieldLabel>
                </Field>
              </div>
              <SheetFooter>
                <SheetClose render={<Button />}>Apply</SheetClose>
              </SheetFooter>
            </SheetContent>
          </Sheet>
        ))}
      </Row>
      <Row label="Drawer">
        <Drawer showSwipeHandle>
          <DrawerTrigger render={<Button variant="outline" />}>Bottom, with handle</DrawerTrigger>
          <DrawerContent>
            <DrawerHeader>
              <DrawerTitle>Add a way to wear it</DrawerTitle>
              <DrawerDescription>Swipe down or press Escape to close.</DrawerDescription>
            </DrawerHeader>
            <div className="flex flex-col gap-4 px-6 py-4">
              <Field>
                <FieldLabel htmlFor="sc-drawer-name">Occasion</FieldLabel>
                <Input id="sc-drawer-name" placeholder="Weekend brunch" />
              </Field>
            </div>
            <DrawerFooter>
              <Button>Add</Button>
              <DrawerClose render={<Button variant="outline" />}>Cancel</DrawerClose>
            </DrawerFooter>
          </DrawerContent>
        </Drawer>
        <Drawer swipeDirection="right">
          <DrawerTrigger render={<Button variant="outline" />}>Right</DrawerTrigger>
          <DrawerContent>
            <DrawerHeader>
              <DrawerTitle>Piece details</DrawerTitle>
              <DrawerDescription>Swipe right to close.</DrawerDescription>
            </DrawerHeader>
            <DrawerFooter>
              <DrawerClose render={<Button variant="outline" />}>Close</DrawerClose>
            </DrawerFooter>
          </DrawerContent>
        </Drawer>
      </Row>
    </Section>
  );
}

function MenusSection() {
  const [showWorn, setShowWorn] = React.useState(true);
  const [showArchived, setShowArchived] = React.useState(false);
  const [sort, setSort] = React.useState("recent");
  return (
    <Section id="menus" title="Popovers, menus and tooltips" description="Popover, DropdownMenu (items, shortcuts, checkboxes, radios, submenu, destructive and disabled items) and Tooltip on every side.">
      <Row label="Popover">
        <Popover>
          <PopoverTrigger render={<Button variant="outline" />}>Rename</PopoverTrigger>
          <PopoverContent>
            <PopoverHeader>
              <PopoverTitle>Rename outfit</PopoverTitle>
              <PopoverDescription>Names show under the outfit card.</PopoverDescription>
            </PopoverHeader>
            <Input defaultValue="Sunday market" aria-label="Outfit name" />
            <Button size="sm" className="self-end">Save</Button>
          </PopoverContent>
        </Popover>
      </Row>
      <Row label="Dropdown menu">
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" />}>
            Actions<CaretDownIcon data-icon="inline-end" />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-56">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Piece</DropdownMenuLabel>
              <DropdownMenuItem><PencilSimpleIcon />Edit<DropdownMenuShortcut>E</DropdownMenuShortcut></DropdownMenuItem>
              <DropdownMenuItem><CopyIcon />Duplicate<DropdownMenuShortcut>⌘D</DropdownMenuShortcut></DropdownMenuItem>
              <DropdownMenuItem disabled><SparkleIcon />Regenerate photo</DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel>Show</DropdownMenuLabel>
              <DropdownMenuCheckboxItem checked={showWorn} onCheckedChange={setShowWorn}>Worn pieces</DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem checked={showArchived} onCheckedChange={setShowArchived}>Archived pieces</DropdownMenuCheckboxItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel>Sort by</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={sort} onValueChange={setSort}>
                <DropdownMenuRadioItem value="recent">Recently added</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="worn">Most worn</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="color">Color</DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuSub>
              <DropdownMenuSubTrigger><BellIcon />Move to</DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuItem>Tops</DropdownMenuItem>
                <DropdownMenuItem>Outerwear</DropdownMenuItem>
                <DropdownMenuItem>Accessories</DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive"><TrashIcon />Delete</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </Row>
      <Row label="Tooltip">
        {["top", "right", "bottom", "left"].map((side) => (
          <Tooltip key={side}>
            <TooltipTrigger render={<Button variant="outline" />}>{side[0].toUpperCase() + side.slice(1)}</TooltipTrigger>
            <TooltipContent side={side}>Tooltip on the {side}</TooltipContent>
          </Tooltip>
        ))}
      </Row>
    </Section>
  );
}

function ToastsSection() {
  return (
    <Section id="toasts" title="Toasts" description="Sonner, always in the light theme (no next-themes, docs/shadcn-migration-issues.md N16).">
      <Row label="Types">
        <Button variant="outline" onClick={() => toast("Outfit saved")}>Default</Button>
        <Button variant="outline" onClick={() => toast.success("Backup downloaded", { description: "wardrobe-2026-12-21.zip" })}>Success</Button>
        <Button variant="outline" onClick={() => toast.info("Sync paused while the import is reviewed")}>Info</Button>
        <Button variant="outline" onClick={() => toast.warning("The free tier limit is close")}>Warning</Button>
        <Button variant="outline" onClick={() => toast.error("Upload failed", { description: "The bucket refused the request." })}>Error</Button>
        <Button variant="outline" onClick={() => toast.loading("Generating the modeled photo…")}>Loading</Button>
        <Button variant="outline" onClick={() => toast("Piece archived", { action: { label: "Undo", onClick: () => toast("Restored") } })}>With action</Button>
        <Button variant="outline" onClick={() => toast.promise(new Promise((resolve) => setTimeout(resolve, 1500)), { loading: "Saving…", success: "Saved", error: "Could not save" })}>Promise</Button>
      </Row>
    </Section>
  );
}

function Showcase() {
  return (
    <TooltipProvider>
      <SidebarProvider>
        <ShowcaseSidebar />
        <SidebarInset>
          <header className="sticky top-0 z-10 flex h-16 shrink-0 items-center gap-2 bg-background/85 px-4 backdrop-blur-md sm:px-6">
            <SidebarTrigger />
            <Separator orientation="vertical" className="mx-1 data-vertical:h-4 data-vertical:self-center" />
            <h1 className="truncate text-lg font-semibold text-foreground">Component showcase</h1>
            <Badge variant="secondary" className="ml-auto">Dev only</Badge>
          </header>
          <div className="mx-auto flex w-full max-w-5xl flex-col gap-16 px-5 py-10 sm:px-10">
            <p className="text-sm text-muted-foreground">shadcn/ui components from <code>src/components/ui/</code> (Base UI, Maia) in the cozy theme (S10): pills, 14–20px corners, surfaces separated by tone and warm shadows, the app's focus rings and curves.</p>
            <ButtonsSection />
            <InputsSection />
            <ChoicesSection />
            <TogglesSection />
            <SurfacesSection />
            <FeedbackSection />
            <LayoutSection />
            <OverlaysSection />
            <MenusSection />
            <ToastsSection />
          </div>
        </SidebarInset>
      </SidebarProvider>
      <Toaster />
    </TooltipProvider>
  );
}

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Showcase />
  </React.StrictMode>,
);
