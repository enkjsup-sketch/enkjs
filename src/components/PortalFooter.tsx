import React from 'react';
import {
  BookOpen,
  Building2,
  ExternalLink,
  HeartHandshake,
  Leaf,
  MapPin,
} from 'lucide-react';

const PortalFooter: React.FC = () => {
  return (
    <footer className="pf-wrap">
      <div className="pf-inner">
        <div className="pf-grid pf-grid-ngo">
          {/* Col 1: Verified Organization Identity */}
          <div className="pf-brand-col">
            <div className="pf-logo">
              <img src="/enkjs-logo.jpg" alt="E.N.K.J.S. Logo" className="pf-logo-img" />
              <div>
                Engineer Kamla Kant Ji Seva Samiti <span>(E.N.K.J.S.)</span>
              </div>
            </div>
            <p className="pf-org-sub">इंजी. कमला कांत जी सेवा समिति • जन सेवा</p>
            <p className="pf-desc">
              A non-profit community welfare and educational organization in Varanasi, Uttar Pradesh,
              dedicated to uplifting underprivileged children and promoting social and environmental
              welfare.
            </p>
          </div>

          {/* Col 2: NGO Programs & Initiatives */}
          <div className="pf-col">
            <h4>Social Initiatives</h4>
            <ul>
              <li>
                <BookOpen size={14} />
                <span>E.N.K.J.S. Prerna Free Coaching Institute (Classes 1–6)</span>
              </li>
              <li>
                <Leaf size={14} />
                <span>Environmental Conservation &amp; Tree Plantation Drives</span>
              </li>
              <li>
                <HeartHandshake size={14} />
                <span>Community Support &amp; Youth Social Service (जन सेवा)</span>
              </li>
            </ul>
          </div>

          {/* Col 3: Location & Google Business Listing */}
          <div className="pf-col">
            <h4>Location &amp; Google Profile</h4>
            <ul>
              <li>
                <Building2 size={14} />
                <span>Non-Governmental Social Welfare Organization</span>
              </li>
              <li>
                <MapPin size={14} />
                <span>BLW Pahari Gate, Varanasi, Uttar Pradesh, India</span>
              </li>
              <li>
                <ExternalLink size={14} />
                <a
                  href="https://share.google/4NzTVaZojfOptvgmV"
                  target="_blank"
                  rel="noreferrer"
                >
                  View Official Google Business Profile
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="pf-bottom">
          <p>
            © {new Date().getFullYear()} Engineer Kamla Kant Ji Seva Samiti (E.N.K.J.S.) • Varanasi,
            Uttar Pradesh
          </p>
          <a
            href="https://share.google/4NzTVaZojfOptvgmV"
            target="_blank"
            rel="noreferrer"
            className="pf-gmb-pill"
          >
            <MapPin size={12} /> Find us on Google Maps
          </a>
        </div>
      </div>
    </footer>
  );
};

export default PortalFooter;
