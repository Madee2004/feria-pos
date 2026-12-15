import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AccessLog } from './access-log.entity.js';
@Injectable()
export class AccessLogService {
  constructor(@InjectRepository(AccessLog) private readonly repo: Repository<AccessLog>) {}
  async record(event: string, identifier: string, userId: number | null, ip: string | null, browser: string | null, sessionId: string | null = null) {
    await this.repo.insert({ event, identifier: identifier.slice(0, 254), userId, ip: ip?.slice(0, 45) ?? null, browser: browser?.slice(0, 2048) ?? null, sessionId });
  }
}
