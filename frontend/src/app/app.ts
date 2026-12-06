import { Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { AdminAuth } from './core/admin/admin-auth';
import { AnalyticsService } from './core/services/analytics.service';
import { CartService } from './core/services/cart.service';
import { LiquidBackground } from './shared/components/liquid-background/liquid-background';
import { PlayerBar } from './shared/components/player-bar/player-bar';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, PlayerBar, LiquidBackground],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly admin = inject(AdminAuth);
  protected readonly cart = inject(CartService);

  constructor() {
    inject(AnalyticsService).start();
  }
}
