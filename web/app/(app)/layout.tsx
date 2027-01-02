import { AppSidebar } from "@/components/app/app-sidebar";
import { FlatProvider } from "@/components/app/flat-provider";
import { QueryProvider } from "@/components/app/query-provider";
import { ThemeSwitch } from "@/components/app/theme-switch";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <FlatProvider>
      <SidebarProvider className="print:min-h-0">
        <AppSidebar />
        <SidebarInset>
          <header className="flex items-center justify-between border-b px-4 py-2 print:hidden">
            <SidebarTrigger />
            <ThemeSwitch />
          </header>
          <div className="flex flex-1 flex-col gap-6 p-4 md:p-8 print:p-0">
            <QueryProvider>{children}</QueryProvider>
          </div>
        </SidebarInset>
      </SidebarProvider>
    </FlatProvider>
  );
}
