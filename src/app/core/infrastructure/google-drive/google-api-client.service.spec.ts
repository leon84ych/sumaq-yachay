// @vitest-environment jsdom

import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { GoogleAuthService } from '../../../features/authentication/services/google-auth-service';
import { GoogleApiClientService } from './google-api-client.service';

describe('GoogleApiClientService', () => {
  it('invalidates authorization on 401 without returning a mutated success result', async () => {
    const auth = {
      getAccessToken: vi.fn().mockResolvedValue('access-token'),
      handleUnauthorized: vi.fn(),
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: { message: 'expired' } }), { status: 401 }),
    ));
    TestBed.configureTestingModule({
      providers: [
        GoogleApiClientService,
        { provide: GoogleAuthService, useValue: auth },
      ],
    });

    await expect(TestBed.inject(GoogleApiClientService).drive('/files')).rejects.toThrow(
      /Reconnect and retry/i,
    );
    expect(auth.handleUnauthorized).toHaveBeenCalledOnce();
  });

  it('coalesces identical GET requests and invalidates them after a spreadsheet write', async () => {
    const auth = {
      getAccessToken: vi.fn().mockResolvedValue('access-token'),
      handleUnauthorized: vi.fn(),
    };
    const fetchMock = vi.fn().mockImplementation(
      async (_url: string, init?: RequestInit) =>
        new Response(JSON.stringify({ method: init?.method ?? 'GET' }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        GoogleApiClientService,
        { provide: GoogleAuthService, useValue: auth },
      ],
    });
    const client = TestBed.inject(GoogleApiClientService);

    await Promise.all([
      client.sheets('sheet-1', "/values/'INDEX'!A:Z"),
      client.sheets('sheet-1', "/values/'INDEX'!A:Z"),
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await client.sheets('sheet-1', "/values/'INDEX'!A:A:append", { method: 'POST' });
    await client.sheets('sheet-1', "/values/'INDEX'!A:Z");
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
