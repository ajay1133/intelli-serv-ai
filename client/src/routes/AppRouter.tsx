import { BrowserRouter as Router, Route, Switch } from 'react-router-dom'
import { HomePage } from '../pages/HomePage.tsx'
import { AdminPanelPage } from '../pages/AdminPanelPage.tsx'
import { TenantPanelPage } from '../pages/TenantPanelPage.tsx'
import { VendorPanelPage } from '../pages/VendorPanelPage.tsx'
import { ConsumerPanelPage } from '../pages/ConsumerPanelPage.tsx'

export function AppRouter() {
  return (
    <Router>
      <Switch>
        <Route path="/admin" component={AdminPanelPage} />
        <Route path="/tenant" component={TenantPanelPage} />
        <Route path="/vendor" component={VendorPanelPage} />
        <Route path="/consumer" component={ConsumerPanelPage} />
        <Route path="/" component={HomePage} />
      </Switch>
    </Router>
  )
}
