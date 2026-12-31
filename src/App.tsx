import {
  CalendarDays,
  ClipboardCheck,
  NotebookText,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, Redirect, Route, Router, Switch, useLocation } from 'wouter';
import { useHashLocation } from 'wouter/use-hash-location';
import { awaitingAnswer, type Permission } from './domain/access';
import { Gate } from './features/account/Gate';
import { AppDataProvider, useAppData } from './features/AppData';
import { EditAdjustmentPage, NewAdjustmentPage } from './features/income/AdjustmentFormPage';
import { IncomePage } from './features/income/IncomePage';
import { EditRevenuePage, NewRevenuePage } from './features/income/RevenueFormPage';
import { WorkedDaysPage } from './features/income/WorkedDaysPage';
import { ExtendPage } from './features/members/ExtendPage';
import { MemberDetailPage } from './features/members/MemberDetailPage';
import { EditMemberPage, NewMemberPage } from './features/members/MemberFormPage';
import { MembersPage } from './features/members/MembersPage';
import { EditPackagePage, NewPackagePage } from './features/members/PackageFormPage';
import { SchedulePage } from './features/schedule/SchedulePage';
import { AccountPage } from './features/settings/AccountPage';
import { CoachPage, NewCoachPage } from './features/settings/CoachPage';
import { ClassRulesPage } from './features/settings/ClassRulesPage';
import { CoachesPage } from './features/settings/CoachesPage';
import { DataPage } from './features/settings/DataPage';
import { ImportPage } from './features/settings/ImportPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { SheetsPage } from './features/settings/SheetsPage';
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
        <Gate>
          {/* Đường dẫn dạng #/… để chạy được trên GitHub Pages mà không cần cấu hình máy chủ. */}
          <Router hook={useHashLocation}>
            <Screens />
            <TabBar />
          </Router>
        </Gate>
        <UpdateBanner />
      </AppDataProvider>
    </FeedbackProvider>
  );
}

/** Màn hình chỉ mở cho người có quyền; người khác về trang đầu. */
function Only({ who, children }: { who: Permission | 'admin'; children: ReactNode }) {
  const { access, allows } = useAppData();
  const isAllowed = who === 'admin' ? access.isAdmin : allows(who);
  return isAllowed ? children : <Redirect to="/" replace />;
}

function Screens() {
  return (
    <Switch>
      <Route path="/" component={TodayPage} />

      <Route path="/members" component={MembersPage} />
      <Route path="/members/new">
        <Only who="members">
          <NewMemberPage />
        </Only>
      </Route>
      <Route path="/members/extend">
        <Only who="extend">
          <ExtendPage />
        </Only>
      </Route>
      <Route path="/members/:id">{({ id }) => <MemberDetailPage key={id} id={id} />}</Route>
      <Route path="/members/:id/edit">
        {({ id }) => (
          <Only who="members">
            <EditMemberPage key={id} id={id} />
          </Only>
        )}
      </Route>
      <Route path="/members/:id/packages/new">
        {({ id }) => (
          <Only who="packages">
            <NewPackagePage key={id} memberId={id} />
          </Only>
        )}
      </Route>
      <Route path="/members/:id/packages/:packageId">
        {({ id, packageId }) => (
          <Only who="packages">
            <EditPackagePage key={packageId} memberId={id} id={packageId} />
          </Only>
        )}
      </Route>

      <Route path="/schedule" component={SchedulePage} />

      <Route path="/training" component={LessonsPage} />
      <Route path="/training/new/:date?">
        {({ date }) => (
          <Only who="lessons">
            <NewLessonPage key={date} {...(date && { date })} />
          </Only>
        )}
      </Route>
      <Route path="/training/lessons/:id">{({ id }) => <LessonPage key={id} id={id} />}</Route>
      <Route path="/training/lessons/:id/edit">
        {({ id }) => (
          <Only who="lessons">
            <EditLessonPage key={id} id={id} />
          </Only>
        )}
      </Route>
      <Route path="/training/lessons/:id/copy">
        {({ id }) => (
          <Only who="lessons">
            <CopyLessonPage key={id} id={id} />
          </Only>
        )}
      </Route>
      <Route path="/training/library/:kind?">
        {({ kind }) => <LibraryPage {...(kind && { kind })} />}
      </Route>
      <Route path="/training/exercises/new/:kind">
        {({ kind }) => (
          <Only who="lessons">
            <NewExercisePage key={kind} kind={kind} />
          </Only>
        )}
      </Route>
      <Route path="/training/exercises/:id">{({ id }) => <ExercisePage key={id} id={id} />}</Route>
      <Route path="/training/exercises/:id/edit">
        {({ id }) => (
          <Only who="lessons">
            <EditExercisePage key={id} id={id} />
          </Only>
        )}
      </Route>

      <Route path="/income" component={IncomePage} />
      <Route path="/income/revenue/:id">
        {({ id }) => (
          <Only who="admin">
            <EditRevenuePage key={id} id={id} />
          </Only>
        )}
      </Route>
      <Route path="/income/adjustment/:id">
        {({ id }) => <EditAdjustmentPage key={id} id={id} />}
      </Route>
      <Route path="/income/:coachId/:month/revenue">
        {({ coachId, month }) => (
          <Only who="admin">
            <NewRevenuePage coachId={coachId} month={month} />
          </Only>
        )}
      </Route>
      <Route path="/income/:coachId/:month/adjustment">
        {({ coachId, month }) => <NewAdjustmentPage coachId={coachId} month={month} />}
      </Route>
      <Route path="/income/:coachId/:month/days">
        {({ coachId, month }) => (
          <Only who="admin">
            <WorkedDaysPage coachId={coachId} month={month} />
          </Only>
        )}
      </Route>

      <Route path="/settings" component={SettingsPage} />
      <Route path="/settings/account" component={AccountPage} />
      <Route path="/settings/class">
        <Only who="admin">
          <ClassRulesPage />
        </Only>
      </Route>
      <Route path="/settings/sheets">
        <Only who="admin">
          <SheetsPage />
        </Only>
      </Route>
      <Route path="/settings/data">
        <Only who="admin">
          <DataPage />
        </Only>
      </Route>
      <Route path="/settings/import">
        <Only who="admin">
          <ImportPage />
        </Only>
      </Route>
      <Route path="/settings/coaches">
        <Only who="admin">
          <CoachesPage />
        </Only>
      </Route>
      <Route path="/settings/coaches/new">
        <Only who="admin">
          <NewCoachPage />
        </Only>
      </Route>
      <Route path="/settings/coaches/:id">
        {({ id }) => (
          <Only who="admin">
            <CoachPage key={id} id={id} />
          </Only>
        )}
      </Route>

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
  const { books, access, hasAccount } = useAppData();
  const waiting = awaitingAnswer(books.adjustments, access, hasAccount).length;
  // Thư viện bài tập là nửa thứ hai của màn hình Giáo án.
  const current = location.startsWith('/training/library') ? '/training' : location;
  if (!TABS.some((tab) => tab.href === current)) return null;
  return (
    <nav className="tabbar" aria-label="Màn hình chính">
      {TABS.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href} aria-current={current === href ? 'page' : undefined}>
          <Icon aria-hidden />
          <span>{label}</span>
          {href === '/income' && waiting > 0 && (
            <span className="badge">
              {waiting}
              <span className="visually-hidden"> khoản chờ duyệt</span>
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}
