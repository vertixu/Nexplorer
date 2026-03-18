import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import Explorer from "@/pages/Explorer";
import { DownloadSaveOverlay } from "@/components/DownloadSaveOverlay";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Explorer} />
      {/* Route mapping /home or anything else back to explorer since path is managed via state/query */}
      <Route path="/:rest*" component={Explorer} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Router />
        <DownloadSaveOverlay />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
