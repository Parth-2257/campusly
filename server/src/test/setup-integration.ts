import 'dotenv/config';
import { getTestDatabaseUrl } from './dbGuard.js';

const testDbUrl = getTestDatabaseUrl();
process.env.DATABASE_URL = testDbUrl;
process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET ||= 'test_access_secret_at_least_32_characters_long';
process.env.JWT_REFRESH_SECRET ||= 'test_refresh_secret_at_least_32_characters_long';
process.env.ID_CARD_TOKEN_SECRET ||= 'test_id_card_secret_at_least_32_characters_long';
process.env.FEE_MOCK_PAYMENT_SECRET ||= 'test_fee_mock_payment_secret_32_chars';
process.env.OUTPASS_TOKEN_SECRET ||= 'test_outpass_token_secret_32_chars_long';
process.env.OUTPASS_PARENT_CONFIRM_SECRET ||= 'test_outpass_parent_secret_32_chars';
process.env.SPORTS_QR_SECRET ||= 'test_sports_qr_secret_at_least_32_chars';
process.env.HEALTH_CERT_SECRET ||= 'test_health_cert_secret_at_least_32_chars';
process.env.TRANSPORT_QR_SECRET ||= 'test_transport_qr_secret_32_chars_long';
process.env.VISITOR_QR_SECRET ||= 'test_visitor_qr_secret_32_chars_long';
process.env.GATE_QR_SECRET ||= 'test_gate_qr_secret_at_least_32_chars';
