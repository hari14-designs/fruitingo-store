import type { Metadata } from 'next';
import { SiteProvider } from '@/context/SiteContext';
import Header from '@/components/header/Header';
import Footer from '@/components/footer/Footer';
import CartDrawer from '@/components/layout/CartDrawer';
import LoginModal from '@/components/layout/LoginModal';
import Toast from '@/components/layout/Toast';
import SiteEffects from '@/components/layout/SiteEffects';
import ChatWidget from '@/components/chat/ChatWidget';

// Shared stylesheets — loaded in the exact same order as the original styles.css
import '@/styles/shared/base.css';
import '@/styles/shared/header.css';
import '@/styles/shared/home.css';
import '@/styles/shared/why-choose.css';
import '@/styles/shared/products.css';
import '@/styles/shared/calculator.css';
import '@/styles/shared/timeline.css';
import '@/styles/shared/nutrition.css';
import '@/styles/shared/faq.css';
import '@/styles/shared/reviews.css';
import '@/styles/shared/cart.css';
import '@/styles/shared/checkout.css';
import '@/styles/shared/footer.css';
import '@/styles/shared/success-modal.css';
import '@/styles/shared/responsive.css';
import '@/styles/shared/slider.css';
import '@/styles/shared/animations.css';
import '@/styles/shared/login-modal.css';
import '@/styles/shared/notifications.css';
import '@/styles/shared/toast.css';
import '@/styles/shared/chat.css';

export const metadata: Metadata = {
  title: 'Fruitingo - Premium Nendran Banana Powder | Organic & 100% Natural Baby Food',
  description:
    'Discover Fruitingo Nendran Banana Powder. Sourced from local farms, 100% natural, preservative-free health supplement and organic baby food. Rich in potassium and fiber.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link
          rel="stylesheet"
          href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css"
        />
      </head>
      <body>
        <SiteProvider>
          <Header />
          {children}
          <Footer />
          <CartDrawer />
          <LoginModal />
          <Toast />
          <SiteEffects />
          <ChatWidget />
        </SiteProvider>
      </body>
    </html>
  );
}
