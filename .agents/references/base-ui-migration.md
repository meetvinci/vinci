# Porting packages/ui from Radix to Base UI

Research notes, 2026-11-29, written before the port. The port is done: `packages/ui` and its callers use `@base-ui/react`, `cmdk` became `command.tsx` on Base UI Autocomplete, and `vaul` became `drawer.tsx` on Base UI Drawer. The goal was the same visuals with Base UI underneath.

## Versions and packages

- In this repo before the port: `radix-ui@^1.6.0` (the combined package), `cmdk@^1.1.1`, `vaul@^1.1.2`, `react-hook-form@^7.80.0`, `tailwindcss@^4.3.3`, `tw-animate-css@^1.4.0` (versions are from the root `package.json` catalog).
- Base UI's current package is `@base-ui/react`. The latest stable release is v1.9.0, from 2026-10-09. The `@base-ui/react` package arrived with v1.0.0 on 2025-12-11, so `@base-ui-components/react` is the old pre-1.0 name. Source: https://base-ui.com/react/overview/releases
- shadcn made Base UI its default for `init`, `shadcn/create` and the docs in July 2026. Radix is "not being deprecated", every component ships for both libraries, and `-b radix` selects Radix. Source: https://ui.shadcn.com/docs/changelog/2026-07-base-ui-default
- shadcn also lists React Aria as a third primitive library, and offers eight styles. Source: https://ui.shadcn.com/docs/changelog
- Base UI component docs live under `/docs/components/base/<name>`, for example https://ui.shadcn.com/docs/components/base/accordion. The registry sources are at `apps/v4/registry/bases/base/ui/*.tsx` in the shadcn GitHub repo, for example https://github.com/shadcn-ui/ui/blob/main/apps/v4/registry/bases/base/ui/select.tsx

## What shadcn offers for migration

- shadcn's official path is an agent skill, not a codemod. Install it with `pnpm dlx skills add shadcn/ui`, then ask for `migrate <component> to base-ui`. It works one component at a time and makes one commit per component on a branch. It writes a report per component to `.migration/`. It applies mechanical changes such as `asChild` to `render` and flags behaviour changes for you to decide. shadcn chose a skill because "codemods break on code you've customized". Source: https://ui.shadcn.com/docs/changelog/2026-07-base-ui-default
- Our components are heavily customised: our own cva variants, `pane`, `panel`, `section-dialog`, `item`, scrollbar utilities and our own class strings. So **do not** pull fresh components with `shadcn add`, because that overwrites our styling with shadcn's. Use the shadcn Base UI sources only as a reference for structure (Portal, Positioner and Popup nesting, which attributes to use), and keep our class strings. The `components.json` file in `apps/web` stays `new-york`; it only affects future `add` calls.
- shadcn has a Base UI version of every Radix-backed component we use: alert-dialog, collapsible, dialog, dropdown-menu, hover-card (built on Preview Card), popover, progress, checkbox, switch, label, select, tabs, tooltip, separator and sidebar. Confirm each one exists before porting it: https://ui.shadcn.com/docs/components/base/<name>

## What we actually use (grep of packages/ui/src)

- `asChild`: about 79 uses. `Slot` from `SlotPrimitive.Slot`: 19 uses, in button, badge, breadcrumb, item, sidebar, `forms/form.tsx` and others.
- `data-[state=open]`: 45 uses. `data-[state=closed]`: 32. `data-[state=active]`: 16 (tabs). `data-[state=checked]`, `data-[state=unchecked]` and `data-[state=indeterminate]` are used too. So are `data-[side=*]` slide-ins and `tw-animate-css` `animate-in`/`animate-out`.
- Radix CSS variables we use:
  - `--radix-select-content-available-height`, `--radix-select-content-transform-origin`, `--radix-select-trigger-height`, `--radix-select-trigger-width`
  - `--radix-dropdown-menu-content-transform-origin`, `--radix-dropdown-menu-content-available-height`
  - `--radix-tooltip-content-transform-origin`
  - `--radix-collapsible-content-height`, used by the `animate-collapsible-up` and `animate-collapsible-down` keyframes
  - the popover and hover-card `*-transform-origin` variables
- `Select` uses `position='popper'` by default.
- `focus:bg-accent` highlights items in the menu and select.
- Outside packages/ui, `apps/web/src/components/rooms/rooms-call.tsx` imports `radix-ui` directly. It must be ported too.
- Not Radix: `cmdk`, `sonner`, and the EmojiPicker primitive. `cmdk` was replaced anyway; `sonner` and the EmojiPicker stay.
- `vaul` (the drawer) is built on Radix Dialog itself. The Radix dialog code stays in the bundle until vaul is replaced. Check that against vaul's own package before claiming "no Radix".

## API mapping

| Radix | Base UI | Source |
|---|---|---|
| `asChild` + `Slot` | `render={<El/>}` or `render={(props, state) => …}`. In our own components (Button, Badge, Item), `useRender({ render, defaultTagName, props })` plus `mergeProps` | https://base-ui.com/react/utils/use-render |
| `X.Portal > X.Content` | `X.Portal > X.Positioner > X.Popup`. `side`, `sideOffset`, `align` and `collisionPadding` move to Positioner | https://base-ui.com/react/components/menu |
| `data-[state=open]` / `data-[state=closed]` on popups | `data-open` / `data-closed`. Transitions use `data-starting-style` / `data-ending-style` | https://base-ui.com/react/handbook/animation |
| `data-[state=open]` on a trigger (we use it on `DropdownMenuSubTrigger`) | `data-popup-open` | https://base-ui.com/react/components/menu |
| `data-[side=*]` | `data-side` on Positioner and Popup (unchanged in Tailwind: `data-[side=bottom]:`) | https://base-ui.com/react/components/preview-card |
| `--radix-*-transform-origin` | `--transform-origin` | https://base-ui.com/react/handbook/animation |
| `--radix-*-content-available-height` | `--available-height` | https://base-ui.com/react/components/select |
| `--radix-select-trigger-width` / `-height` | `--anchor-width` / `--anchor-height`, set on Positioner | https://base-ui.com/react/components/select |
| `--radix-collapsible-content-height` | `--collapsible-panel-height`. Panel gets `data-open`/`data-closed` and starting/ending styles. Trigger gets `data-panel-open` | https://base-ui.com/react/components/collapsible |
| Tabs trigger `data-[state=active]` | Tab `data-active`. A hidden panel gets `data-hidden` | https://base-ui.com/react/components/tabs |
| Checkbox `data-[state=checked\|unchecked\|indeterminate]` | `data-checked` / `data-unchecked` / `data-indeterminate` on Root and Indicator | https://base-ui.com/react/components/checkbox |
| Menu `ItemIndicator` | `CheckboxItemIndicator` / `RadioItemIndicator` | https://base-ui.com/react/components/menu |
| `DropdownMenu.Sub` / `SubTrigger` / `SubContent` | `Menu.SubmenuRoot` / `SubmenuTrigger` / a nested Portal, Positioner and Popup | https://base-ui.com/react/components/menu |
| `DropdownMenu.Label` | `Menu.GroupLabel`, placed inside `Menu.Group` or `Menu.RadioGroup` | https://base-ui.com/react/components/menu |
| HoverCard (`openDelay` / `closeDelay` on Root) | PreviewCard. `delay` (default 600) and `closeDelay` (default 300) are props of the **Trigger** | https://base-ui.com/react/components/preview-card |
| Select `Content` / `Viewport` | `Positioner > Popup > List`, plus `ScrollUpArrow` / `ScrollDownArrow`. Items get `data-highlighted` / `data-selected`. Trigger and Value get `data-placeholder` | https://base-ui.com/react/components/select |

## Behaviour differences and gotchas specific to this code

1. **Select positioning.** Base UI defaults to `alignItemWithTrigger={true}`, which overlays the popup on the trigger like Radix `item-aligned` does. Our default is `position='popper'`. To keep the same look, set `alignItemWithTrigger={false}` on Positioner, plus `sideOffset={4}` in place of the `data-[side=bottom]:translate-y-1` hack. When alignment is active, `data-side` becomes `"none"`. Source: https://base-ui.com/react/components/select. Replace `min-w-(--radix-select-trigger-width)` with `min-w-(--anchor-width)` and `max-h-(--radix-select-content-available-height)` with `max-h-(--available-height)`. Move the Viewport's `p-1` and height classes onto `Select.List`/`Popup`. Select's `value`/`onValueChange` typing and the `items` prop for rendering labels in `Value` differ from Radix, so check every caller.
2. **`focus:bg-accent` on items.** Radix moves DOM focus to the highlighted item. Base UI documents `data-highlighted` as its highlight signal. Rewrite to `data-highlighted:bg-accent data-highlighted:text-accent-foreground` (and the `data-[variant=destructive]:focus:*` variants likewise) so hover and keyboard highlight stay identical. Source: https://base-ui.com/react/components/menu
3. **Exit animations.** `tw-animate-css` `animate-out` keyframes still work, because Base UI keeps the popup mounted until animations finish. Map `data-[state=closed]:animate-out` to `data-closed:animate-out` and `data-[state=open]:animate-in` to `data-open:animate-in`. Leave the classes unchanged otherwise, so the same keyframes run. Source: https://base-ui.com/react/handbook/animation
4. **Collapsible keyframes.** The `animate-collapsible-down`/`-up` keyframes in the theme CSS read `--radix-collapsible-content-height`. Change them to `--collapsible-panel-height`, or switch to Base UI's transition pattern (`h-(--collapsible-panel-height) data-starting-style:h-0 data-ending-style:h-0`). The first option is the safer pixel match.
5. **The sidebar uses `data-[state=…]` that is not Radix.** In shadcn's sidebar, `data-state=expanded|collapsed` comes from our own component, not from Radix. Do not rename those. Only touch attributes that a Radix primitive emits. Search each `data-[state=open]` back to the element that sets it before changing it. Descendant selectors such as `group-data-[state=open]/collapsible:` and `[&[data-state=open]>svg]:rotate-180` are the most likely to break silently.
6. **Label.** Radix Label is a `<label>` that blocks text selection on double-click. Base UI has no standalone Label. Use a plain `<label>`, or `Field.Label` where a Field is used. `forms/form.tsx` imports `LabelPrimitive` only as a type; change it to `ComponentProps<'label'>`.
7. **Form and Slot.** `FormControl` uses `Slot` to inject `id` and `aria-*` into any child. Replace it with `useRender({ render: children, props })`, or a small `cloneElement` wrapper. Keep react-hook-form as it is. Base UI `Checkbox` and `Switch` render a span with a hidden `<input>` (https://base-ui.com/react/components/checkbox), so `Controller` must wire up `checked`/`onCheckedChange`, and `ref` goes to the span, so focus-on-error needs `inputRef`.
8. **Button `asChild`.** There are about 79 call sites, many in apps. Either add `render` to Button/Badge/Item and migrate the callers, or keep an `asChild` prop on *our* components, implemented with `useRender`, so callers do not change. The repo rule is "no compatibility shims", so migrate the callers to `render`.
9. **`DropdownMenu` `modal`, Popover `Anchor`, `onOpenAutoFocus`, Tooltip `Provider`.** Each has a Base UI counterpart with different prop names (for example, Base UI open-change callbacks receive event details). Port per component, reading the shadcn base source.

## Recommended plan

1. **Per component on one branch, not one big change.** The two libraries can coexist, as shadcn says, so port one primitive per commit. Keep `radix-ui` until the last one is done.
2. **Order** (simple to tricky, leaves first):
   1. separator, progress, label
   2. switch, checkbox
   3. collapsible
   4. tabs
   5. tooltip
   6. popover
   7. hover-card to preview-card
   8. dialog, alert-dialog, section-dialog
   9. dropdown-menu, rooms-settings-menu
   10. select
   11. Slot users: button, button-loading, badge, breadcrumb, card, item, pane, panel, sidebar, form, rooms-chat-viewer
   12. `apps/web/.../rooms-call.tsx`

   Finally, drop `radix-ui` from the catalog.
3. **For each component:** read our file and the shadcn base source, rebuild the nesting, translate the attributes and variables using the table above, and keep every class string otherwise byte-for-byte.
4. **Verify visually.** Before starting, capture screenshots of a fixed state matrix (light and dark; closed, open and each side; checked, unchecked and indeterminate; hover and keyboard highlight; select with a placeholder and with a value; mid-animation frames with animations disabled) using Playwright `toHaveScreenshot` against the running web app. Re-run after each component and require zero pixel diffs, apart from deliberate fixes. Also compare computed `transform-origin`, the popup width relative to its trigger, and the select offset. Then run `bun run check` and `bun run lint`.
5. Optionally, use the shadcn migration skill to draft each step, then review its `.migration/` report for any classes it replaced with shadcn defaults.
