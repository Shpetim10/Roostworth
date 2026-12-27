"use client";

import { Calculator, FileText, Map, Target, CircleHelp } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

import { useFlat } from "@/components/app/flat-provider";
import { Wordmark } from "@/components/app/wordmark";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";

const ITEMS = [
  { href: "/map", label: "Map", icon: Map },
  { href: "/simulate", label: "Simulator", icon: Calculator },
  { href: "/guess", label: "Guess the price", icon: CircleHelp },
  { href: "/card", label: "Decision Card", icon: FileText },
  { href: "/model", label: "Accuracy", icon: Target },
];

function ScreenLinks({ linkTo }: { linkTo: (path: string) => string }) {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();

  return (
    <SidebarMenu>
      {ITEMS.map(({ href, label, icon: Icon }) => (
        <SidebarMenuItem key={href}>
          <SidebarMenuButton
            isActive={pathname === href}
            render={
              <Link
                href={linkTo(href)}
                onClick={() => setOpenMobile(false)}
                aria-current={pathname === href ? "page" : undefined}
              />
            }
          >
            <Icon />
            <span>{label}</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );
}

function ScreenLinksWithFlat() {
  return <ScreenLinks linkTo={useFlat().linkTo} />;
}

export function AppSidebar() {
  const { setOpenMobile } = useSidebar();

  return (
    <Sidebar>
      <SidebarHeader>
        <Link
          href="/"
          onClick={() => setOpenMobile(false)}
          className="rounded-md p-2 outline-ring focus-visible:outline-2"
        >
          <Wordmark />
        </Link>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <Suspense fallback={<ScreenLinks linkTo={(path) => path} />}>
              <ScreenLinksWithFlat />
            </Suspense>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
