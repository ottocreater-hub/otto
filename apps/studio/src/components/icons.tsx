/**
 * Único ponto de entrada de ícones do app (o lint proíbe importar a biblioteca fora daqui).
 * Desenhos: Solar Icons, por 480 Design (CC BY 4.0), crédito no README.
 *
 * `XIcon` é o traço Linear, para controles. `XDuotoneIcon` é o Bold Duotone, para o item ativo do
 * menu, estados vazios e landing. Todos herdam `currentColor`, aceitam `size-*`, são `aria-hidden`
 * sem `aria-label` e funcionam em componente de servidor (nada de "use client" aqui).
 */
import type { ComponentProps, ComponentType } from "react";

export type IconProps = ComponentProps<"svg">;
export type Icon = ComponentType<IconProps>;

// Reexportação direta, sem embrulho: assim cada página leva só os desenhos que usa. Um embrulho
// aqui juntaria todos os ícones em qualquer página.

// Navegação e conteúdo
export { SunIcon } from "@solar-icons/react/linear/sun";
export { SunIcon as SunDuotoneIcon } from "@solar-icons/react/bold-duotone/sun";
export { BellIcon } from "@solar-icons/react/linear/bell";
export { BellIcon as BellDuotoneIcon } from "@solar-icons/react/bold-duotone/bell";
export { KanbanSquareIcon as BoardIcon } from "@solar-icons/react/linear/kanban-square";
export { KanbanSquareIcon as BoardDuotoneIcon } from "@solar-icons/react/bold-duotone/kanban-square";
export { CalendarIcon } from "@solar-icons/react/linear/calendar";
export { CalendarIcon as CalendarDuotoneIcon } from "@solar-icons/react/bold-duotone/calendar";
export { LayersIcon } from "@solar-icons/react/linear/layers";
export { LayersIcon as LayersDuotoneIcon } from "@solar-icons/react/bold-duotone/layers";
export { ChartIcon } from "@solar-icons/react/linear/chart";
export { ChartIcon as ChartDuotoneIcon } from "@solar-icons/react/bold-duotone/chart";
export { PlugIcon } from "@solar-icons/react/linear/plug";
export { LockKeyholeIcon as LockIcon } from "@solar-icons/react/linear/lock-keyhole";
export { ShieldCheckIcon as ShieldIcon } from "@solar-icons/react/linear/shield-check";
export { PlugIcon as PlugDuotoneIcon } from "@solar-icons/react/bold-duotone/plug";
export { DocumentTextIcon as DocumentIcon } from "@solar-icons/react/linear/document-text";
export { DocumentTextIcon as DocumentDuotoneIcon } from "@solar-icons/react/bold-duotone/document-text";
export { StarsIcon as SparklesIcon } from "@solar-icons/react/linear/stars";
export { StarsIcon as SparklesDuotoneIcon } from "@solar-icons/react/bold-duotone/stars";
export { ChatRoundLineIcon as ChatDuotoneIcon } from "@solar-icons/react/bold-duotone/chat-round-line";
export { LightbulbIcon } from "@solar-icons/react/linear/lightbulb";
export { ScissorsIcon } from "@solar-icons/react/linear/scissors";
export { VideocameraIcon as VideoIcon } from "@solar-icons/react/linear/videocamera";
export { TicketIcon } from "@solar-icons/react/linear/ticket";
export { MagnifierIcon as SearchIcon } from "@solar-icons/react/linear/magnifier";
export { StarIcon } from "@solar-icons/react/linear/star";
export { KeyMinimalisticIcon as KeyIcon } from "@solar-icons/react/linear/key-minimalistic";
export { LetterUnreadIcon as MailDuotoneIcon } from "@solar-icons/react/bold-duotone/letter-unread";

// Ações
export { AddIcon as PlusIcon } from "@solar-icons/react/linear/add";
export { CloseIcon } from "@solar-icons/react/linear/close";
export { CheckIcon } from "@solar-icons/react/linear/check";
export { CopyIcon } from "@solar-icons/react/linear/copy";
export { TrashBinTrashIcon as TrashIcon } from "@solar-icons/react/linear/trash-bin-trash";
export { DownloadMinimalisticIcon as DownloadIcon } from "@solar-icons/react/linear/download-minimalistic";
export { RefreshIcon } from "@solar-icons/react/linear/refresh";
export { RestartIcon as RetryIcon } from "@solar-icons/react/linear/restart";
export { FilterIcon } from "@solar-icons/react/linear/filter";
export { MaximizeSquareMinimalisticIcon as ExpandIcon } from "@solar-icons/react/linear/maximize-square-minimalistic";
export { MenuDotsIcon as MoreIcon } from "@solar-icons/react/linear/menu-dots";
export { HamburgerMenuIcon as MenuIcon } from "@solar-icons/react/linear/hamburger-menu";
export { Logout2Icon as LogOutIcon } from "@solar-icons/react/linear/logout-2";
export { EyeIcon } from "@solar-icons/react/linear/eye";
export { EyeOffIcon } from "@solar-icons/react/linear/eye-off";
export { GalleryOffIcon as ImageOffIcon } from "@solar-icons/react/linear/gallery-off";
export { GalleryIcon } from "@solar-icons/react/linear/gallery";

// Setas
export { ArrowLeftIcon } from "@solar-icons/react/linear/arrow-left";
export { ArrowRightIcon } from "@solar-icons/react/linear/arrow-right";
export { AltArrowDownIcon as ChevronDownIcon } from "@solar-icons/react/linear/alt-arrow-down";
export { AltArrowUpIcon as ChevronUpIcon } from "@solar-icons/react/linear/alt-arrow-up";
export { AltArrowLeftIcon as ChevronLeftIcon } from "@solar-icons/react/linear/alt-arrow-left";
export { AltArrowRightIcon as ChevronRightIcon } from "@solar-icons/react/linear/alt-arrow-right";

// Preferências
export { MoonIcon } from "@solar-icons/react/linear/moon";
export { MonitorIcon } from "@solar-icons/react/linear/monitor";
export { PaletteIcon } from "@solar-icons/react/linear/palette";
export { GlobalIcon as LanguagesIcon } from "@solar-icons/react/linear/global";

// Estados e avisos
export { CheckCircleIcon } from "@solar-icons/react/linear/check-circle";
export { InfoCircleIcon as InfoIcon } from "@solar-icons/react/linear/info-circle";
export { DangerCircleIcon as AlertIcon } from "@solar-icons/react/linear/danger-circle";
export { DangerTriangleIcon as WarningIcon } from "@solar-icons/react/linear/danger-triangle";
export { CloseCircleIcon as ErrorIcon } from "@solar-icons/react/linear/close-circle";
export { ClockCircleIcon as ClockIcon } from "@solar-icons/react/linear/clock-circle";
export { AlarmIcon as OverdueIcon } from "@solar-icons/react/linear/alarm";
export { UnlinkIcon } from "@solar-icons/react/linear/unlink";
// Cheios: o botão de tocar do modo gravação.
export { PlayIcon } from "@solar-icons/react/bold/play";
export { PauseIcon } from "@solar-icons/react/bold/pause";
export { CloudOffIcon } from "@solar-icons/react/linear/cloud-off";

// Editor do roteiro
export { TextBoldIcon as BoldIcon } from "@solar-icons/react/linear/text-bold";
export { TextItalicIcon as ItalicIcon } from "@solar-icons/react/linear/text-italic";
export { LinkIcon } from "@solar-icons/react/linear/link";
export { ListUnorderedIcon as BulletListIcon } from "@solar-icons/react/linear/list-unordered";
export { ListOrderedIcon as NumberedListIcon } from "@solar-icons/react/linear/list-ordered";
export { ChecklistMinimalisticIcon as ChecklistIcon } from "@solar-icons/react/linear/checklist-minimalistic";
export { QuoteIcon } from "@solar-icons/react/linear/quote";
export { MinusIcon as DividerIcon } from "@solar-icons/react/linear/minus";

/** Base dos desenhos próprios, para o que a Solar não tem. Mesmo traço: 1.5 e pontas redondas. */
function Stroke({ children, ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={24}
      height={24}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={props["aria-label"] ? undefined : true}
      {...props}
    >
      {children}
    </svg>
  );
}

// Desenhos próprios
export function Heading1Icon(props: IconProps) {
  return (
    <Stroke {...props}>
      <path d="M3.5 6v12M11.5 6v12M3.5 12h8M16.5 12l2.5-1.8V18" />
    </Stroke>
  );
}

export function Heading2Icon(props: IconProps) {
  return (
    <Stroke {...props}>
      <path d="M3.5 6v12M11.5 6v12M3.5 12h8M16 11.8c.3-1.1 1.2-1.8 2.4-1.8 1.4 0 2.4.9 2.4 2.1 0 .8-.4 1.4-1.1 2L16 18h5" />
    </Stroke>
  );
}

export function Heading3Icon(props: IconProps) {
  return (
    <Stroke {...props}>
      <path d="M3.5 6v12M11.5 6v12M3.5 12h8M16.2 10.8c.5-.5 1.3-.8 2.2-.8 1.4 0 2.3.8 2.3 1.9s-1 1.9-2.3 1.9c1.5 0 2.6.9 2.6 2.1S19.9 18 18.4 18c-1 0-1.9-.4-2.4-1" />
    </Stroke>
  );
}

/** Duas setas pequenas, do seletor de conta. */
export function ChevronsUpDownIcon(props: IconProps) {
  return (
    <Stroke {...props}>
      <path d="m7.5 9.5 4.5-4.5 4.5 4.5M7.5 14.5 12 19l4.5-4.5" />
    </Stroke>
  );
}

/** Arco de 3/4, para girar com `animate-spin`. */
export function SpinnerIcon(props: IconProps) {
  return (
    <Stroke {...props}>
      <path d="M12 3a9 9 0 1 1-9 9" />
    </Stroke>
  );
}

/** Marca de outra empresa, só para identificar o sistema ou o serviço. Preenchida, segue o texto. */
function Logo({ d, viewBox = "0 0 24 24", ...props }: IconProps & { d: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={viewBox}
      width={24}
      height={24}
      fill="currentColor"
      aria-hidden={props["aria-label"] ? undefined : true}
      {...props}
    >
      <path d={d} />
    </svg>
  );
}

// Logos: GitHub (Primer Octicons, MIT), Apple (Simple Icons, CC0) e os quatro quadrados do Windows.
export function GithubIcon(props: IconProps) {
  return (
    <Logo
      viewBox="0 0 16 16"
      d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"
      {...props}
    />
  );
}

export function AppleIcon(props: IconProps) {
  return (
    <Logo
      d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"
      {...props}
    />
  );
}

export function WindowsIcon(props: IconProps) {
  return (
    <Logo
      d="M3 3h8.5v8.5H3zM12.5 3H21v8.5h-8.5zM3 12.5h8.5V21H3zM12.5 12.5H21V21h-8.5z"
      {...props}
    />
  );
}
