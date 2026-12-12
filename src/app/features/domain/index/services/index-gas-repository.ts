import { inject, Injectable } from "@angular/core";
import { IndexRaw, IndexRawValues } from "../model/index-model";
import { DOMAIN_API } from "../../../../core/infrastructure/persistence-api.port";
import { GASDomainRepositoryAbstract } from "../../../../core/infrastructure/gas/gas-domain-repository-abstract";
import { IndexRecord } from "../model/index-model";
import { IndexGASMapper } from "../model/index-gas.mapper";


@Injectable({
  providedIn: 'root',
})
export class IndexGASRepository extends GASDomainRepositoryAbstract<IndexRecord, IndexRaw, IndexRawValues> {
  
  override domain: string= "INDEX";
  override api = inject(DOMAIN_API);
  override mapper = inject(IndexGASMapper);



}