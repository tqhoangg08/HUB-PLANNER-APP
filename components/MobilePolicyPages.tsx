import React from 'react';
import { MobileHandbookPage } from './MobileHandbookPage';
import { PrivacyPolicy } from './PrivacyPolicy';
import { TermsOfUse } from './TermsOfUse';

export const MobilePrivacyPolicy = () => (
    <MobileHandbookPage title="Chính sách bảo mật" subtitle="Cam kết bảo vệ dữ liệu">
        <PrivacyPolicy />
    </MobileHandbookPage>
);

export const MobileTermsOfUse = () => (
    <MobileHandbookPage title="Điều khoản dịch vụ" subtitle="Quy định sử dụng nền tảng">
        <TermsOfUse />
    </MobileHandbookPage>
);
