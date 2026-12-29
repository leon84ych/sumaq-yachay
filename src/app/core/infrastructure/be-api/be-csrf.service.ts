import { DOCUMENT } from '@angular/common';
import { HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class BeCsrfService {
  private readonly document = inject(DOCUMENT);

  headers(): HttpHeaders {
    const prefix = `${encodeURIComponent('XSRF-TOKEN')}=`;
    const cookie = this.document.cookie.split(';').map((part) => part.trim())
      .find((part) => part.startsWith(prefix));
    const token = cookie ? decodeURIComponent(cookie.slice(prefix.length)) : '';
    return token ? new HttpHeaders({ 'X-XSRF-TOKEN': token }) : new HttpHeaders();
  }
}
