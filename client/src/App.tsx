import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import AppShell from "@/components/layout/AppShell";
import Home from "@/pages/Home";

const Translate = lazy(() => import("@/pages/Translate"));
const TalkToSign = lazy(() => import("@/pages/TalkToSign"));
const Training = lazy(() => import("@/pages/Training"));

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/translate" component={Translate} />
      <Route path="/talk-to-sign" component={TalkToSign} />
      <Route path="/training" component={Training} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <AppShell>
          <Suspense fallback={<div role="status" className="min-h-[50vh] flex items-center justify-center text-sm text-slate-600">กำลังเปิดหน้า...</div>}>
            <Router />
          </Suspense>
        </AppShell>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
