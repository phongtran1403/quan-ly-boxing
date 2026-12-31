import {
  CalendarDays,
  ClipboardCheck,
  NotebookText,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { Link, Redirect, Route, Router, Switch, useLocation } from 'wouter';
import { useHashLocation } from 'wouter/use-hash-location';
import { AppDataProvider } from './features/AppData';
import { IncomePage } from './features/income/IncomePage';
import { EditRevenuePage, NewRevenuePage } from './features/income/RevenueFormPage';
import { SettlePage } from './features/income/SettlePage';
import { MemberDetailPage } from './features/members/MemberDetailPage';
import { EditMemberPage, NewMemberPage } from './features/members/MemberFormPage';
import { MembersPage } from './features/members/MembersPage';
import { EditPackagePage, NewPackagePage } from './features/members/PackageFormPage';
import { SchedulePage } from './features/schedule/SchedulePage';
import { ImportPage } from './features/settings/ImportPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { SyncPage } from './features/settings/SyncPage';
import { TodayPage } from './features/today/TodayPage';
import { EditExercisePage, NewExercisePage } from './features/training/ExerciseFormPage';
import { ExercisePage } from './features/training/ExercisePage';
import { CopyLessonPage, EditLessonPage, NewLessonPage } from './features/training/LessonFormPage';
import { LessonPage } from './features/training/LessonPage';
import { LessonsPage } from './features/training/LessonsPage';
import { LibraryPage } from './features/training/LibraryPage';
import { FeedbackProvider } from './ui/Feedback';
import { UpdateBanner } from './UpdateBanner';

export function App() {
  return (
    <FeedbackProvider>
      <AppDataProvider>
        {/* Đường dẫn dạng #/… để chạy được trên GitHub Pages mà không cần cấu hình máy chủ. */}
        <Router hook={useHashLocation}>
          <Screens />
          <TabBar />
          <UpdateBanner />
        </Router>
      </AppDataProvider>
    </FeedbackProvider>
  );
}

function Screens() {
  return (
    <Switch>
      <Route path="/" component={TodayPage} />
      <Route path="/members" component={MembersPage} />
      <Route path="/members/new" component={NewMemberPage} />
      <Route path="/members/:id">{({ id }) => <MemberDetailPage key={id} id={id} />}</Route>
      <Route path="/members/:id/edit">{({ id }) => <EditMemberPage key={id} id={id} />}</Route>
      <Route path="/members/:id/packages/new">
        {({ id }) => <NewPackagePage key={id} memberId={id} />}
      </Route>
      <Route path="/members/:id/packages/:packageId">
        {({ id, packageId }) => <EditPackagePage key={packageId} memberId={id} id={packageId} />}
      </Route>
      <Route path="/schedule" component={SchedulePage} />
      <Route path="/training" component={LessonsPage} />
      <Route path="/training/new/:date?">
        {({ date }) => <NewLessonPage key={date} {...(date && { date })} />}
      </Route>
      <Route path="/training/lessons/:id">{({ id }) => <LessonPage key={id} id={id} />}</Route>
      <Route path="/training/lessons/:id/edit">
        {({ id }) => <EditLessonPage key={id} id={id} />}
      </Route>
      <Route path="/training/lessons/:id/copy">
        {({ id }) => <CopyLessonPage key={id} id={id} />}
      </Route>
      <Route path="/training/library/:kind?">
        {({ kind }) => <LibraryPage {...(kind && { kind })} />}
      </Route>
      <Route path="/training/exercises/new/:kind">
        {({ kind }) => <NewExercisePage key={kind} kind={kind} />}
      </Route>
      <Route path="/training/exercises/:id">{({ id }) => <ExercisePage key={id} id={id} />}</Route>
      <Route path="/training/exercises/:id/edit">
        {({ id }) => <EditExercisePage key={id} id={id} />}
      </Route>
      <Route path="/income" component={IncomePage} />
      <Route path="/income/:month/new">
        {({ month }) => <NewRevenuePage key={month} month={month} />}
      </Route>
      <Route path="/income/:month/settle">
        {({ month }) => <SettlePage key={month} month={month} />}
      </Route>
      <Route path="/income/:month/:id">{({ id }) => <EditRevenuePage key={id} id={id} />}</Route>
      <Route path="/settings" component={SettingsPage} />
      <Route path="/settings/import" component={ImportPage} />
      <Route path="/settings/sync" component={SyncPage} />
      <Route>
        <Redirect to="/" replace />
      </Route>
    </Switch>
  );
}

const TABS: readonly { href: string; label: string; icon: LucideIcon }[] = [
  { href: '/', label: 'Hôm nay', icon: ClipboardCheck },
  { href: '/members', label: 'Học viên', icon: Users },
  { href: '/training', label: 'Giáo án', icon: NotebookText },
  { href: '/schedule', label: 'Lịch tuần', icon: CalendarDays },
  { href: '/income', label: 'Hoa hồng', icon: Wallet },
];

/** Chỉ hiện ở năm màn hình chính; trang con dùng nút quay lại. */
function TabBar() {
  const [location] = useLocation();
  // Thư viện bài tập là nửa thứ hai của màn hình Giáo án.
  const current = location.startsWith('/training/library') ? '/training' : location;
  if (!TABS.some((tab) => tab.href === current)) return null;
  return (
    <nav className="tabbar" aria-label="Màn hình chính">
      {TABS.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href} aria-current={current === href ? 'page' : undefined}>
          <Icon aria-hidden />
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  );
}
