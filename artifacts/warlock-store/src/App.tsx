import { type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from 'sonner';
import { Route, Switch, useLocation, Router as WouterRouter } from 'wouter';

import { Redirect } from '@/components/Redirect';
import NotFound from '@/pages/not-found';

// Customer pages
import HomePage from '@/pages/customer/HomePage';
import CollectionsPage from '@/pages/customer/CollectionsPage';
import ProductPage from '@/pages/customer/ProductPage';
import CartPage from '@/pages/customer/CartPage';
import CheckoutPage from '@/pages/customer/CheckoutPage';
import OrderConfirmationPage from '@/pages/customer/OrderConfirmationPage';
import AboutPage from '@/pages/customer/AboutPage';
import ContactPage from '@/pages/customer/ContactPage';
import CustomerLayout from '@/components/layout/CustomerLayout';

// Admin pages
import LoginPage from '@/pages/admin/LoginPage';
import DashboardPage from '@/pages/admin/DashboardPage';
import ProductsPage from '@/pages/admin/ProductsPage';
import ProductFormPage from '@/pages/admin/ProductFormPage';
import CategoriesPage from '@/pages/admin/CategoriesPage';
import OrdersPage from '@/pages/admin/OrdersPage';
import CustomersPage from '@/pages/admin/CustomersPage';
import MessagesPage from '@/pages/admin/MessagesPage';
import InventoryPage from '@/pages/admin/InventoryPage';
import SettingsPage from '@/pages/admin/SettingsPage';
import AdminLayout from '@/components/layout/AdminLayout';

const queryClient = new QueryClient();

function Router() {
  return (
    <RoutedErrorBoundary>
      <Switch>
        {/* Admin Routes */}
        <Route path="/admin/login" component={LoginPage} />
        <Route path="/admin" component={() => <Redirect to="/admin/dashboard" />} />
        
        <Route path="/admin/*">
          <AdminLayout>
            <Switch>
              <Route path="/admin/dashboard" component={DashboardPage} />
              <Route path="/admin/products" component={ProductsPage} />
              <Route path="/admin/products/new" component={ProductFormPage} />
              <Route path="/admin/products/:id/edit" component={ProductFormPage} />
              <Route path="/admin/categories" component={CategoriesPage} />
              <Route path="/admin/orders" component={OrdersPage} />
              <Route path="/admin/customers" component={CustomersPage} />
              <Route path="/admin/messages" component={MessagesPage} />
              <Route path="/admin/inventory" component={InventoryPage} />
              <Route path="/admin/settings" component={SettingsPage} />
              <Route component={NotFound} />
            </Switch>
          </AdminLayout>
        </Route>

        {/* Customer Routes */}
        <Route path="/*">
          <CustomerLayout>
            <Switch>
              <Route path="/" component={HomePage} />
              <Route path="/collections" component={CollectionsPage} />
              <Route path="/collections/:category" component={CollectionsPage} />
              <Route path="/product/:slug" component={ProductPage} />
              <Route path="/cart" component={CartPage} />
              <Route path="/checkout" component={CheckoutPage} />
              <Route path="/order-confirmation" component={OrderConfirmationPage} />
              <Route path="/about" component={AboutPage} />
              <Route path="/contact" component={ContactPage} />
              <Route component={NotFound} />
            </Switch>
          </CustomerLayout>
        </Route>
      </Switch>
    </RoutedErrorBoundary>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
        <Router />
      </WouterRouter>
      <Toaster position="top-center" />
    </QueryClientProvider>
  );
}

export default App;
