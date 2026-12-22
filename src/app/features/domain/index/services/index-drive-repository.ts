import { inject, Injectable } from "@angular/core";
import { IndexRaw, IndexRawValues } from "../model/index-model";
import { DOMAIN_API } from "../../../../core/infrastructure/persistence-api.port";
import { DriveDomainRepository } from "../../../../core/infrastructure/google-drive/drive-domain-repository";
import { IndexRecord } from "../model/index-model";
import { IndexDriveMapper } from "../model/index-drive.mapper";


@Injectable({
  providedIn: 'root',
})
export class IndexDriveRepository extends DriveDomainRepository<IndexRecord, IndexRaw, IndexRawValues> {
  
  override domain: string= "INDEX";
  override api = inject(DOMAIN_API);
  override mapper = inject(IndexDriveMapper);



}