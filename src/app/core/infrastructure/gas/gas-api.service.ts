import { inject, Injectable } from "@angular/core";
import { TranslocoService } from "@jsverse/transloco";
import { ConfigService } from "../../services/config/config.service";
import { PermissionService } from "../../services/permission/permission.service";


/**
 * GAS BE will always return EntityRow wich extends Record<string, unknown> 
 * This layer only know about Row entities, never Records
 * The loading screen is managed withing the UI layer
 */

@Injectable({
    providedIn: 'root',
})
export class GASAPI {

    protected transloco = inject(TranslocoService);
    protected permissionService = inject(PermissionService);
    protected configService = inject(ConfigService);

    protected getWebAppUrl(): string {
        return this.configService.getWebAppUrl();
    }

    protected getGasTimeoutMs(): number {
        return this.configService.getGasTimeoutMs();
    }

    protected captureRole(response: unknown): void {
        if (this.isRecord(response) && typeof response['role'] === 'string') {
            this.permissionService.setRole(response['role']);
        }
    }

    protected isRecord(value: unknown): value is Record<string, unknown> {
        return typeof value === 'object' && value !== null && !Array.isArray(value);
    }

}