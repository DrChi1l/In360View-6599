import { isPublicCoverageArea } from "./lib/marketing-content";
import {lazy,Suspense,useEffect} from "react";
import {Loading} from "./components/empty-state";
const Clients=lazy(()=>import("./pages/clients"));
const MarketingPage=lazy(()=>import("./pages/marketing"));
const GuruTraining=lazy(()=>import("./pages/guru-training"));
const GuruManagement=lazy(()=>import("./pages/guru-management"));
import { Link, Redirect, Route, Switch } from "wouter";
import { Logo } from "./components/logo";
import { Provider } from "./components/provider";
import { GuestOnly, Protected } from "./components/protected";
import { authClient } from "./lib/auth";

const loadLanding=()=>import("./pages/landing");
const Landing=lazy(loadLanding);
const Prices=lazy(()=>import("./pages/prices"));
const SoftwarePricing=lazy(()=>import("./pages/software-pricing"));
const Terms=lazy(()=>import("./pages/terms"));
const Founding50=lazy(()=>import("./pages/founding50"));
const Founding50Admin=lazy(()=>import("./pages/founding50-admin"));
const Privacy=lazy(()=>import("./pages/privacy"));
const Dashboard=lazy(()=>import("./pages/index"));
const Properties=lazy(()=>import("./pages/properties"));
const PropertyForm=lazy(()=>import("./pages/property-form"));
const PropertyDetail=lazy(()=>import("./pages/property-detail"));
const Bookings=lazy(()=>import("./pages/bookings"));
const Reports=lazy(()=>import("./pages/reports"));
const ReportDetail=lazy(()=>import("./pages/report-detail"));
const RoomDetail=lazy(()=>import("./pages/room-detail"));
const ReportSign=lazy(()=>import("./pages/report-sign"));
const ReportView=lazy(()=>import("./pages/report-view"));
const SearchPage=lazy(()=>import("./pages/search"));
const ReportTemplates=lazy(()=>import("./pages/report-templates"));
const AccountDeletion=lazy(()=>import("./pages/account-deletion"));
const AccountDeletionRequests=lazy(()=>import("./pages/account-deletion-requests"));
const Account=lazy(()=>import("./pages/account"));
const ReportProperty=lazy(()=>import("./pages/report-property"));
const NewReport=lazy(()=>import("./pages/new-report"));
const PasswordRecovery=lazy(()=>import("./pages/password-recovery"));
const passwordRecoveryEnabled=import.meta.env.VITE_ENABLE_PASSWORD_RECOVERY==="1";
const BrandedReports=lazy(()=>import("./pages/branded-reports"));
const SoftwareHelp=lazy(()=>import("./pages/software-help"));
const TenantReport=lazy(()=>import("./pages/tenant-report"));
const Invoices=lazy(()=>import("./pages/invoices"));
const InvoiceView=lazy(()=>import("./pages/invoice-view"));
const MyBookings=lazy(()=>import("./pages/my-bookings"));
const TenancySigningTenant = lazy(() => import("./pages/tenancy-signing-tenant"));
const TenancyAgreementWorkspace = lazy(() => import("./pages/tenancy-agreement-workspace"));
const TenancyAgreementExample = lazy(() => import("./pages/tenancy-agreement-workspace").then(m => ({default: m.TenancyAgreementExample})));
const TenancyOnboardingDemo = lazy(() => import("./pages/move-in-packs-preview"));

function OpeningPage({label}: {label: string}) {
  return <div role="status" className="grid min-h-screen content-center justify-items-center bg-canvas text-center"><Logo size={28}/><Loading label={label} className="py-4"/></div>;
}

function HomeRoute() {
  const session = authClient.useSession();
  useEffect(() => {
    // Don’t wait for the signed-out session check to start fetching the homepage.
    if (session.isPending) void loadLanding().catch(() => {});
  }, [session.isPending]);
  if (session.isPending) return <OpeningPage label="Opening In360View…"/>;
  if (session.data?.user) {
    return (
      <Protected>
        <Dashboard />
      </Protected>
    );
  }
  return <Landing />;
}

function MissingPage() {
  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, follow";
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);
  return <main className="grid min-h-screen place-items-center bg-canvas px-5 py-12 text-ink-900">
    <div className="w-full max-w-xl rounded-2xl border border-ink-200 bg-white p-7 sm:p-10">
      <Link href="/welcome" aria-label="In360View public homepage" className="inline-flex"><Logo size={30}/></Link>
      <p className="mt-8 text-xs font-bold uppercase tracking-widest text-brand-800">Page not found</p>
      <h1 className="mt-3 text-3xl font-bold leading-tight tracking-tight sm:text-4xl">We couldn’t find that page.</h1>
      <p className="mt-3 max-w-sm text-sm leading-relaxed text-ink-700">The link may have changed. You can return to the homepage or get in touch if you need help.</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/welcome" className="inline-flex min-h-11 items-center rounded-lg bg-brand-800 px-4 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2">Back to homepage</Link>
        <Link href="/contact" className="inline-flex min-h-11 items-center rounded-lg border border-ink-200 px-4 text-sm font-semibold text-brand-800 focus-visible:outline-2 focus-visible:outline-offset-2">Contact us</Link>
      </div>
    </div>
  </main>;
}

function App() {
  return (
    <Provider>
      <Suspense fallback={<OpeningPage label="Opening page…"/>}>
      <Switch>
        <Route path="/t/:token">
          {(params) => <TenantReport token={params.token} />}
        </Route>
        {/* Public: people who booked follow a private emailed link. */}
        <Route path="/my-bookings/:token">{(params) => <MyBookings token={params.token} />}</Route>
        <Route path="/my-bookings">
          <MyBookings />
        </Route>
        {/* Spanish entry links (the language itself is picked up in lib/i18n). */}
        <Route path="/es">
          <Redirect to="/" replace />
        </Route>
        <Route path="/es/prices">
          <Redirect to="/prices" replace />
        </Route>
        <Route path="/es/terms">
          <Redirect to="/terms" replace />
        </Route>
        <Route path="/es/privacy">
          <Redirect to="/privacy" replace />
        </Route>
        <Route path="/founding-50"><Founding50 /></Route>
        <Route path="/founding-50/manage"><Protected><Founding50Admin /></Protected></Route>
        <Route path="/branded-reports"><BrandedReports /></Route>
        <Route path="/getting-started"><SoftwareHelp view="start" /></Route>
        <Route path="/help"><SoftwareHelp view="help" /></Route>
        <Route path="/help/:article">{params=><SoftwareHelp view="help" article={params.article} />}</Route>
        <Route path="/faq"><SoftwareHelp view="faq" /></Route>
        <Route path="/cookies"><SoftwareHelp view="cookies" /></Route>
        <Route path="/software-terms"><SoftwareHelp view="terms" /></Route>
        <Route path="/data-processing"><SoftwareHelp view="data" /></Route>
        <Route path="/sign-up"><SoftwareHelp view="signup" /></Route>
        <Route path="/signup"><Redirect to="/sign-up" replace /></Route>
        <Route path="/workspace-sign-up"><GuestOnly><Landing /></GuestOnly></Route>
        <Route path="/support"><Redirect to="/help" replace /></Route>
        <Route path="/delete-account"><AccountDeletion /></Route>
        <Route path="/account/deletion-requests"><Protected><AccountDeletionRequests /></Protected></Route>
        <Route path="/privacy">
          <Privacy />
        </Route>
        <Route path="/forgot-password">{passwordRecoveryEnabled?<PasswordRecovery key="request" mode="request" />:<Redirect to="/help/account-and-beta" replace />}</Route>
        <Route path="/reset-password">{passwordRecoveryEnabled?<PasswordRecovery key="reset" mode="reset" />:<Redirect to="/help/account-and-beta" replace />}</Route>
        <Route path="/sign-in">
          <GuestOnly>
            <Landing />
          </GuestOnly>
        </Route>

        <Route path="/welcome"><Landing /></Route>
        <Route path="/">
          <HomeRoute />
        </Route>

        <Route path="/mid-term/new"><Protected><NewReport midTermOnly /></Protected></Route>

        <Route path="/properties">
          <Protected>
            <Properties />
          </Protected>
        </Route>

        <Route path="/properties/new">
          <Protected>
            <PropertyForm />
          </Protected>
        </Route>

        <Route path="/properties/:id/edit">
          {(params) => (
            <Protected>
              <PropertyForm id={params.id} />
            </Protected>
          )}
        </Route>

        <Route path="/properties/:id/inspect">
          {(params) => (
            <Protected>
              <NewReport propertyId={params.id} />
            </Protected>
          )}
        </Route>

        <Route path="/properties/:id">
          {(params) => (
            <Protected>
              <PropertyDetail id={params.id} />
            </Protected>
          )}
        </Route>

        <Route path="/guru-demo"><Redirect to="/#coming-next" /></Route>
        <Route path="/tenancy-onboarding/sign"><TenancySigningTenant /></Route>
        <Route path="/tenancy-onboarding/workspace"><TenancyAgreementWorkspace /></Route>
        <Route path="/tenancy-onboarding/example"><TenancyAgreementExample /></Route>
        <Route path="/tenancy-onboarding"><TenancyOnboardingDemo /></Route>
        {import.meta.env.VITE_MOVE_IN_PACKS_PREVIEW === "1" && <Route path="/preview/move-in-packs"><TenancyOnboardingDemo /></Route>}

        {["letting-agents","landlords","inventory-clerks","technology","sample-reports","areas","about","contact"].map(page=><Route key={page} path={"/"+page}><MarketingPage key={page} page={page}/></Route>)}
        <Route path="/areas/:area">{params=>isPublicCoverageArea(params.area)?<MarketingPage key={params.area} page="areas" area={params.area}/>:<Redirect to="/contact" replace/>}</Route>
        <Route path="/software-pricing"><SoftwarePricing /></Route>
        <Route path="/prices">
          <Prices />
        </Route>

        <Route path="/terms">
          <Terms />
        </Route>

        <Route path="/bookings">
          <Protected>
            <Bookings />
          </Protected>
        </Route>

        <Route path="/clients"><Protected><Clients /></Protected></Route>
        <Route path="/reports">
          <Protected>
            <Reports />
          </Protected>
        </Route>

        <Route path="/reports/new"><Protected><ReportProperty /></Protected></Route>

        <Route path="/reports/:id/view">
          {(params) => (
            <Protected>
              <ReportView id={params.id} />
            </Protected>
          )}
        </Route>

        <Route path="/reports/:id/sign">
          {(params) => (
            <Protected>
              <ReportSign id={params.id} />
            </Protected>
          )}
        </Route>

        <Route path="/reports/:id/rooms/:roomId">
          {(params) => (
            <Protected>
              <RoomDetail reportId={params.id!} roomId={params.roomId!} />
            </Protected>
          )}
        </Route>

        <Route path="/reports/:id">
          {(params) => (
            <Protected>
              <ReportDetail id={params.id} />
            </Protected>
          )}
        </Route>

        <Route path="/invoices/:id">
          {(params) => (
            <Protected>
              <InvoiceView id={params.id!} />
            </Protected>
          )}
        </Route>

        <Route path="/invoices">
          <Protected>
            <Invoices />
          </Protected>
        </Route>

        <Route path="/search">
          <Protected>
            <SearchPage />
          </Protected>
        </Route>

        <Route path="/guru-training"><Protected><GuruTraining /></Protected></Route>

        <Route path="/guru-management">
          <Protected><GuruManagement /></Protected>
        </Route>

        {import.meta.env.VITE_REPORT_TEMPLATE_STUDIO==="1"&&<Route path="/account/report-templates"><Protected><ReportTemplates /></Protected></Route>}

        <Route path="/account">
          <Protected>
            <Account />
          </Protected>
        </Route>

        <Route><MissingPage /></Route>
      </Switch>
      </Suspense>
    </Provider>
  );
}

export default App;
