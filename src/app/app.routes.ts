import { Routes } from '@angular/router';
import { backendSessionGuard } from './core/infrastructure/be-api/backend-session.guard';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'catalog',
    pathMatch: 'full',
  },
  {
    path: 'catalog',
    loadComponent: () => import('./features/catalog/book/book/book').then((m) => m.BookList),
  },
  {
    path: 'books',
    redirectTo: 'catalog',
    pathMatch: 'full',
  },
  {
    path: 'learn',
    loadComponent: () => import('./features/learn/learn/learn.component').then((m) => m.Learn),
  },
  {
    path: 'quiz',
    loadComponent: () =>
      import('./features/quiz/question-practice/question-practice.component').then(
        (m) => m.QuestionPracticeComponent,
      ),
  },
  {
    path: 'catalog/:id',
    loadComponent: () =>
      import('./features/catalog/book-detail/book-detail/book-detail').then((m) => m.BookDetail),
  },
  {
    path: 'books/:id',
    redirectTo: 'catalog/:id',
  },
  {
    path: 'book/:id',
    redirectTo: 'catalog/:id',
  },
  {
    path: 'documentation',
    loadComponent: () =>
      import('./features/documentation/documentation.component').then(
        (m) => m.DocumentationComponent,
      ),
  },
  {
    path: 'documentation/:manual',
    loadComponent: () =>
      import('./features/documentation/documentation.component').then(
        (m) => m.DocumentationComponent,
      ),
  },
  {
    path: 'master-catalog',
    canActivate: [backendSessionGuard],
    loadComponent: () =>
      import('./features/master-catalog/master-catalog.component').then((m) => m.MasterCatalogComponent),
  },
  {
    path: 'admin/profiles',
    canActivate: [backendSessionGuard],
    data: { adminOnly: true },
    loadComponent: () =>
      import('./features/admin-profiles/admin-profiles.component').then((m) => m.AdminProfilesComponent),
  },
  {
    path: 'users',
    loadComponent: () =>
      import('./features/user-search/user-search/user-search.component').then(
        (m) => m.UserSearchComponent,
      ),
  },
  {
    path: 'users/:username',
    loadComponent: () =>
      import('./features/profile/profile.component').then((m) => m.ProfileComponent),
  },
  {
    path: 'profile',
    loadComponent: () =>
      import('./features/profile/profile.component').then((m) => m.ProfileComponent),
  },
  {
    path: 'up/:userId',
    loadComponent: () =>
      import('./features/profile/profile.component').then((m) => m.ProfileComponent),
  },
  {
    path: 'profile/:userId',
    loadComponent: () =>
      import('./features/profile/profile.component').then((m) => m.ProfileComponent),
  },
  {
    path: '**',
    redirectTo: 'catalog',
  },
];
