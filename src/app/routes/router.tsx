import { createBrowserRouter, Navigate } from 'react-router'
import { Layout } from '../../widgets/Layout'
import { LoginPage } from '../../pages/LoginPage'
import { TripsPage } from '../../pages/TripsPage'
import { TripPage } from '../../pages/TripPage'
import { TripSectionPage } from '../../pages/TripSectionPage'
import { RoutePage } from '../../pages/RoutePage'
import { ChecklistPage } from '../../pages/ChecklistPage'
import { PollsPage } from '../../pages/PollsPage'
import { ExpensesPage } from '../../pages/ExpensesPage'
import { JoinTripPage } from '../../pages/JoinTripPage'
import { NotFoundPage } from '../../pages/NotFoundPage'
import { RegisterPage } from '../../pages/RegisterPage'
import { ProfilePage } from '../../pages/ProfilePage'
import { GuestRoute } from './GuestRoute'
import { ProtectedRoute } from './ProtectedRoute'

export const router = createBrowserRouter([
  {
    element: <GuestRoute />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
    ],
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <Layout />,
        children: [
          { path: '/', element: <TripsPage /> },
          { path: '/profile', element: <ProfilePage /> },
          { path: '/join/:inviteToken', element: <JoinTripPage /> },
          {
            path: '/trips/:tripId',
            element: <TripPage />,
            children: [
              { index: true, element: <Navigate to="route" replace /> },
              { path: 'route', element: <RoutePage /> },
              { path: 'checklist', element: <ChecklistPage /> },
              { path: 'polls', element: <PollsPage /> },
              { path: 'expenses', element: <ExpensesPage /> },
              { path: 'dates', element: <TripSectionPage title="Даты" /> },
            ],
          },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
])
