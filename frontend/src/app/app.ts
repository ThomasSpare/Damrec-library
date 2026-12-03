import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { PlayerBar } from './shared/components/player-bar/player-bar';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, PlayerBar],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {}
